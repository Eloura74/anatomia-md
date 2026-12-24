// Atlas de coupes, sonde de profondeur, recherche dans les fiches et fiche imprimable.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let t;
before(async () => { t = await session({ width: 1440, height: 860 }); await t.load(); await t.page.waitForFunction(() => !window.atlas.viewer.loading); });
after(() => t.close());

const choose = name => t.page.evaluate(name => window.atlas.choose(window.atlas.concepts.find(c => c.en === name)), name);
const drawn = () => t.page.waitForFunction(() => Number(document.querySelector('#slice-canvas').dataset.parts) > 0);
const level = () => t.page.textContent('#slice-level');

// Position a l'ecran d'un point de la scene.
const onScreen = point => t.page.evaluate(([x, y, z]) => {
  const v = window.atlas.viewer, r = v.canvas.getBoundingClientRect(), p = v.camera.position.clone().set(x, y, z).project(v.camera);
  return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height];
}, point);

test('atlas de coupes : la tranche suit la structure choisie et coupe aussi la vue 3D', async () => {
  await choose('liver');
  await t.page.click('#btn-slices');
  await drawn();
  await t.page.waitForFunction(() => /En regard de (T|L)\d/.test(document.querySelector('#slice-level').textContent));
  assert.equal(await t.page.evaluate(() => window.atlas.state.clip.axis), 1);
  const first = await level();
  await t.page.click('#slice-up');
  await t.page.click('#slice-up');
  await t.page.waitForFunction(before => document.querySelector('#slice-level').textContent !== before, first);
});

test('atlas de coupes : toucher la tranche choisit une structure', async () => {
  await t.page.click('#btn-reset');
  await t.page.click('#btn-slices');
  await drawn();
  await t.page.click('[data-plane="sagittal"]');
  await t.page.waitForTimeout(1500);
  const box = await t.page.locator('#slice-canvas').boundingBox();
  for (const share of [0.5, 0.4, 0.6, 0.3]) {
    await t.page.mouse.click(box.x + box.width / 2, box.y + box.height * share);
    if (await t.page.evaluate(() => window.atlas.state.selection.size)) break;
  }
  assert.equal(await t.page.evaluate(() => window.atlas.state.selection.size), 1);
  assert.notEqual(await t.page.textContent('#name'), '');
});

test('atlas de coupes : exercice, puis fermeture qui retire la coupe 3D', async () => {
  await t.page.click('#slice-quiz');
  assert.match(await t.page.textContent('#slice-question'), /Touchez sur la coupe : /);
  await t.page.click('#slices-close');
  assert.equal(await t.page.isVisible('#slices'), false);
  assert.equal(await t.page.evaluate(() => window.atlas.state.clip.axis), 0);
});

test('une visite reprend la vue : la tranche se retire avec sa coupe', async () => {
  await t.page.click('#btn-reset');
  await t.page.click('#btn-slices');
  await drawn();
  await t.page.locator('#tour-list button').first().click();
  await t.page.waitForSelector('#slices', { state: 'hidden' });
  assert.equal(await t.page.evaluate(() => window.atlas.state.clip.axis), 0);
  await t.page.click('#tour-quit');
});

test('sonde : de la peau vers la profondeur, et la liste ouvre la fiche', async () => {
  await t.page.click('#btn-reset');
  await t.page.click('#btn-probe');
  await t.page.waitForTimeout(1200);
  const [x, y] = await onScreen([0.04, 1.27, 0.12]);
  await t.page.mouse.click(x, y);
  await t.page.waitForSelector('#probe-list li');
  const rows = await t.page.locator('#probe-list li').allTextContents();
  assert.match(rows[0], /^0,0 cmPeau/);
  assert.ok(rows.some(r => /côte/.test(r)) && rows.some(r => /poumon/.test(r)), rows.join(' | '));
  await t.page.locator('#probe-list button', { hasText: 'côte' }).first().click();
  assert.match(await t.page.textContent('#name'), /côte/);
  await t.page.click('#probe-close');
  assert.equal(await t.page.isVisible('#probe'), false);
});

test('recherche : un mot du texte trouve la structure', async () => {
  await t.page.fill('#q', 'insuline');
  assert.match(await t.page.textContent('#results'), /Dans le texte des fiches.*Pancréas/s);
  await t.page.locator('#results li.in-card').first().dispatchEvent('mousedown');
  assert.equal(await t.page.textContent('#name'), 'Pancréas');
});

test('fiche imprimable : vue, texte et credit, seuls a l impression', async () => {
  await t.page.evaluate(() => { window.print = () => { window.printed = true; }; });
  await t.page.click('#print-card');
  await t.page.waitForFunction(() => window.printed);
  await t.page.emulateMedia({ media: 'print' });
  assert.equal(await t.page.isVisible('#print-sheet img'), true);
  assert.equal(await t.page.isVisible('#dock'), false);
  assert.match(await t.page.textContent('#print-sheet'), /Pancréas.*insuline.*non validé médicalement/s);
  await t.page.emulateMedia({ media: null });
  assert.deepEqual(t.errors, []);
});
