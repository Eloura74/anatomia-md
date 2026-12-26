// Relations tirees des fiches, parcours d'apprentissage et progression locale.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let s;
before(async () => { s = await session(); await s.load(); await s.page.waitForFunction(() => !window.atlas.viewer.loading); });
after(async () => { await s?.close(); });
const run = (fn, arg) => s.page.evaluate(fn, arg);
const choose = name => run(en => window.atlas.choose(window.atlas.concepts.find(c => c.en === en)), name);
const relations = () => s.page.textContent('#relations-list');

test('biceps : attaches, nerf et mouvements ; l os renvoie au muscle', async () => {
  await choose('long head of left biceps brachii');
  const text = await relations();
  assert.match(text, /Naît sur.*Scapula gauche.*Se termine sur.*Radius gauche.*Nerf musculo-cutané.*Mouvement du coude/s);
  await s.page.click('#relations-list button:has-text("Radius gauche")');
  assert.equal(await s.page.textContent('#name'), 'Radius gauche');
  assert.match(await relations(), /Terminaison de.*Chef long du biceps brachial gauche/s);
});

test('un nerf montre ses muscles sur le squelette, et dit qu il n est pas dessine', async () => {
  await choose('right brachialis');
  await s.page.click('#relations-list button:has-text("Nerf musculo-cutané")');
  assert.equal(await s.page.textContent('#relation-name'), 'Nerf musculo-cutané');
  assert.match(await s.page.textContent('#relation-text'), /4 muscles.*pas dessiné/);
  assert.equal(await run(() => window.atlas.state.selection.size), 4);
  await s.page.click('#relation-close');
  assert.equal(await s.page.isHidden('#relation'), true);
  assert.equal(await run(() => window.atlas.state.isolated), null);
});

test('parcours : decouvrir jusqu au bout, puis l etape est cochee', async () => {
  await s.page.click('#tab-apprendre');
  await s.page.click('#btn-learn');
  await s.page.click('[data-path="jambe"] [data-stage="decouvrir"]');
  assert.match(await s.page.textContent('#tour-text'), /Tibia droit/);
  for (let n = 0; n < 9; n++) await s.page.click('#tour-next');
  assert.equal(await s.page.locator('#learn[open]').count(), 1);
  assert.match(await s.page.textContent('[data-path="jambe"] [data-stage="decouvrir"]'), /✓/);
});

test('comprendre : dix questions au plus, une seule bonne reponse, progression gardee', async () => {
  await s.page.click('[data-path="cuisse"] [data-stage="comprendre"]');
  const total = Number((await s.page.textContent('#quiz-kind')).match(/sur (\d+)/)[1]);
  assert.ok(total >= 5 && total <= 10, String(total));
  for (let n = 0; n < total; n++) {
    assert.equal(await s.page.locator('#quiz-choices button').count(), 4);
    await s.page.click('#quiz-choices button >> nth=0');
    assert.equal(await s.page.locator('#quiz-choices .right').count(), 1);
    await s.page.click('#quiz-next');
  }
  assert.match(await s.page.textContent('#quiz-text'), /réponse.* sur/);
  const saved = await run(() => JSON.parse(localStorage.getItem('anatomia.progression')));
  assert.ok(saved.paths.cuisse.comprendre && saved.paths.jambe.decouvrir);
  assert.ok(Object.keys(saved.structures).length >= 3);
  await s.page.click('#quiz-quit');
});

test('aucune erreur dans la console', () => assert.deepEqual(s.errors, []));
