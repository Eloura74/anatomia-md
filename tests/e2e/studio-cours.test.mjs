// Studio de cours (animation, annotations, question, examen), passerelles des fiches, Focus, revision ciblee et bilan.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let s;
before(async () => { s = await session(); await s.load(); await s.page.waitForFunction(() => window.atlas?.studio && !window.atlas.viewer.loading); });
after(async () => { await s?.close(); });
const run = (fn, arg) => s.page.evaluate(fn, arg);
const tap = id => run(x => document.querySelector(x).click(), id);
const choose = en => run(x => window.atlas.choose(window.atlas.concepts.find(c => c.en === x)), en);

test('un cours complet : vue annotee, question, animation a un instant choisi, puis examen', async () => {
  await tap('#btn-lessons');
  await choose('right femur');
  await tap('#lesson-add');
  await run(() => { document.querySelector('.lesson-more').open = true; });
  await s.page.locator('.lesson-more button', { hasText: 'Annoter la structure' }).click();
  const more = s.page.locator('.lesson-more').first();
  await more.locator('.lesson-note input').first().fill('Le plus long os du corps');
  await more.locator('input[placeholder^="Question"]').fill('Quel est cet os ?');
  for (const [n, text] of [[1, 'Le tibia'], [2, 'Le fémur'], [3, 'L’humérus']]) await more.locator(`input[placeholder^="Réponse ${n}"]`).fill(text);
  await more.locator('input[type="radio"]').nth(1).check();
  await tap('#lesson-add');
  await run(() => { document.querySelectorAll('.lesson-more')[1].open = true; });
  await s.page.locator('.lesson-more').nth(1).locator('select').selectOption('infarctus');
  await run(() => { const r = document.querySelectorAll('.lesson-more')[1].querySelector('input[type="range"]'); r.value = 50; r.dispatchEvent(new Event('change')); });
  await s.page.waitForFunction(() => window.atlas.sceneNow());
  await tap('#physio-quit');

  await tap('#lesson-present');
  await s.page.waitForFunction(() => document.querySelector('.scene-note:not([hidden]) span')?.textContent === 'Le plus long os du corps');
  assert.equal(await s.page.locator('#lecture-ask button').count(), 3);
  await s.page.locator('#lecture-ask button', { hasText: 'Le tibia' }).click();
  assert.equal(await s.page.locator('#lecture-ask .right').textContent(), 'Le fémur');
  await tap('#lecture-next');
  await s.page.waitForFunction(() => window.atlas.sceneNow());
  const T = await run(() => window.atlas.sceneNow().T);
  assert.ok(T >= 3.4 && T < 4.4, `instant ${T}`);
  assert.equal(await s.page.locator('#physio').isVisible(), false);
  assert.ok(await s.page.locator('#lecture-play').isVisible());
  await tap('#lecture-quit');
  assert.equal(await run(() => window.atlas.sceneNow() || null), null);

  // Garde sur l'appareil, sans rien perdre ; les questions passent dans un examen.
  const saved = await run(() => JSON.parse(localStorage.getItem('anatomia.lessons'))[0].steps);
  assert.equal(saved[0].notes[0].n, 'right femur'); assert.equal(saved[0].ask.right, 1); assert.equal(saved[1].anim.id, 'infarctus');
  await tap('#lesson-exam');
  assert.ok(await s.page.locator('#exam-editor').isVisible());
  assert.equal(await s.page.locator('#exam-questions li').count(), 1);
  await tap('#exam-close-editor');
});

test('fiche : cas, trajets, coupe et Focus', async () => {
  await choose('right ureter');
  assert.deepEqual(await s.page.locator('#links-cases button').allTextContents(), ['Calcul rénal']);
  assert.deepEqual(await s.page.locator('#links-trips button').allTextContents(), ['Le trajet de l\'urine']);
  await tap('#act-spot');
  const got = await run(() => { const v = window.atlas.viewer, shown = v.parts.filter(p => p.mesh.visible); return { full: shown.filter(p => !p.ghost).length, ghost: shown.filter(p => p.ghost).length }; });
  assert.equal(got.full, 1); assert.ok(got.ghost >= 3 && got.ghost < 60, `${got.ghost} voisines`);
  await tap('#act-slice');
  await s.page.waitForFunction(() => window.atlas.sliceState());
  const slice = await run(() => { const box = window.atlas.viewer.parts[window.atlas.meta.parts.findIndex(p => p.en === 'right ureter')].box; return { level: window.atlas.sliceState().level, low: box.min.y, high: box.max.y }; });
  assert.ok(slice.level > slice.low && slice.level < slice.high);
  await run(() => window.atlas.setMode('body'));
});

test('revision ciblee : regions justes, difficulte, bilan tire des reponses', async () => {
  await tap('#btn-learn');
  assert.equal(await s.page.locator('#learn-cases li').count(), 10);
  await s.page.selectOption('#learn-system', '2'); await s.page.selectOption('#learn-side', 'jambe'); await s.page.selectOption('#learn-level', '5');
  await tap('#learn-name');
  await s.page.waitForFunction(() => window.atlas.quiz.active);
  assert.equal(await s.page.locator('#quiz-choices button').count(), 6);
  const names = await s.page.locator('#quiz-choices button').allTextContents();
  assert.ok(!names.some(n => /cervicale|humérus|radius|mandibule|crâne|côte/i.test(n)), names.join());
  await s.page.locator('#quiz-choices button').first().click();
  await tap('#quiz-quit');
  await tap('#btn-learn');
  assert.equal(await s.page.locator('#learn-stats .stat').count(), 1);
  assert.match(await s.page.textContent('#learn-stats .stat small'), /^[01] sur 1$/);
  await run(() => document.getElementById('learn').close());
});

test('aucune erreur dans la console', () => assert.deepEqual(s.errors, []));
