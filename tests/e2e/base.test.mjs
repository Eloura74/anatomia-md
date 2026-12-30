// Socle : ce qui fonctionnait doit continuer a fonctionner.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let s;
before(async () => { s = await session(); await s.load(); });
after(async () => { await s?.close(); });
const run = (fn, arg) => s.page.evaluate(fn, arg);
const visible = () => run(() => window.atlas.viewer.parts.filter(p => p && p.mesh.visible).length);

test('le corps entier se charge', async () => {
  assert.ok(await visible() > 400);
  assert.equal(await s.page.locator('#layers li').count(), 10);
});

test('recherche au clavier puis fiche', async () => {
  await s.page.fill('#q', 'femur');
  await s.page.press('#q', 'Enter');
  assert.match(await s.page.textContent('#name'), /f[ée]mur/i);
  assert.ok(await run(() => window.atlas.state.selection.size) > 0);
});

test('isoler, annuler, reinitialiser', async () => {
  const before = await visible();
  await s.page.click('#act-isolate');
  assert.ok(await visible() < 10);
  await s.page.click('#btn-undo');
  assert.ok(await visible() > 100);
  await s.page.click('#btn-reset');
  assert.equal(await visible(), before);
});

test('coupe et vue eclatee', async () => {
  await s.page.click('#btn-clip');
  await s.page.click('#axes button[data-axis="2"]');
  assert.equal(await run(() => window.atlas.state.clip.axis), 2);
  await s.page.click('#clip-off');
  await s.page.click('#btn-explode');
  await s.page.fill('#explode', '0.8');
  assert.ok(await run(() => window.atlas.viewer.parts.some(p => p && p.goal.length() > 0.05)));
  await s.page.click('#btn-reset');
});

test('visite guidee : avancer et quitter', async () => {
  await s.page.click('#tour-list button >> nth=0');
  assert.match(await s.page.textContent('#tour-title'), /étape 1 sur/);
  await s.page.click('#tour-next');
  assert.match(await s.page.textContent('#tour-title'), /étape 2 sur/);
  await s.page.click('#tour-quit');
  assert.equal(await s.page.isHidden('#tour'), true);
});

test('exercices : localiser et nommer', async () => {
  await run(() => window.atlas.startQuiz('name'));
  assert.equal(await s.page.locator('#quiz-choices button').count(), 4);
  await s.page.click('#quiz-choices button >> nth=0');
  assert.match(await s.page.textContent('#quiz-score'), /sur 1/);
  await s.page.click('#quiz-quit');
  await run(() => window.atlas.startQuiz('find'));
  assert.match(await s.page.textContent('#quiz-text'), /Cliquez sur/);
  await s.page.click('#quiz-quit');
});

test('les quinze ensembles d organes et les sept regions s ouvrent', async () => {
  const ids = await run(async () => {
    await window.atlas.setMode('studio', 'coeur');
    return [...document.querySelectorAll('#organ-list button')].map(b => b.dataset.id);
  });
  assert.equal(ids.length, 22);
  for (const id of ids) {
    await run(id => window.atlas.studio.open(id), id);
    const [open, count] = await run(() => [window.atlas.studio.organ.id, window.atlas.studio.viewer.parts.filter(Boolean).length]);
    assert.equal(open, id);
    assert.ok(count > 0, id);
  }
});

test('atelier : filtre, selection, lien de vue restaure', async () => {
  await run(() => window.atlas.studio.open('coeur'));
  await s.page.fill('#s-filter', 'aorte');
  await s.page.click('#part-list .part >> nth=0');
  const chosen = await s.page.textContent('#picked-name');
  await s.page.click('#btn-share');
  const url = await s.page.inputValue('#share-url');
  await run(() => document.querySelector('#share').close());
  await s.page.goto('about:blank');
  await s.load('#' + url.split('#')[1]);
  await s.page.waitForFunction(name => document.querySelector('#picked-name').textContent === name, chosen);
});

test('apparence memorisee', async () => {
  await s.page.click('#btn-look');
  await s.page.click('#prefs [data-pref="ui"] [data-value="clair"]');
  assert.equal(await run(() => document.documentElement.dataset.theme), 'clair');
  await s.page.click('#prefs [data-pref="ui"] [data-value="sombre"]');
  await s.page.click('#btn-look');
});

test('aucune erreur dans la console', () => {
  assert.deepEqual(s.errors, []);
});
