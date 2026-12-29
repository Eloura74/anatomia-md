// Niveaux scolaires : textes, exercices, contenus retires en primaire, verrou.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

const open = [];
const at = async (level, size = {}) => {
  const s = await session(size);
  open.push(s);
  await s.page.addInitScript(l => { if (!sessionStorage.getItem('pret')) { sessionStorage.setItem('pret', '1'); localStorage.setItem('anatomia.prefs', JSON.stringify({ quality: 'eco', level: l })); localStorage.setItem('anatomia.intro', '1'); localStorage.setItem('anatomia.tutoriel', '{"vu":1}'); } }, level);
  await s.load();
  await s.page.waitForFunction(() => !window.atlas.viewer.loading);
  return { ...s, run: (fn, arg) => s.page.evaluate(fn, arg) };
};
after(async () => { for (const s of open) await s.close(); });

test('primaire : la peau et l’appareil génital ne sont ni chargés, ni nommés, ni trouvables', async () => {
  const { run, page, errors } = await at('primaire');
  const left = await run(() => window.atlas.viewer.parts.filter(Boolean).map(p => window.atlas.meta.parts[p.index].en).filter(n => /penis|testis|scrotum|epididymis|deferent|seminal|prostate|urethra|pubic|^skin$/.test(n)));
  assert.deepEqual(left, []);
  assert.deepEqual(await run(() => window.atlas.concepts.filter(c => /penis|testis|scrotum|genital|perineum|pubic|^skin$/.test(c.en)).map(c => c.en)), []);
  await page.click('#kid-ask');
  await page.fill('#kid-q', 'c’est quoi le pénis');
  await page.locator('#kid-form .go').click();
  assert.match(await page.textContent('#kid-title'), /pas reconnu/);
  const found = await run(async () => { const f = await window.atlas.ask('c’est quoi les testicules'); return [f.title, !!f.concept]; });
  assert.deepEqual(found, ['Je n’ai pas reconnu cette partie du corps', false]);
  for (const id of ['mode-studio', 'tab-cliniques', 'btn-compare', 'btn-commands']) assert.equal(await page.isVisible(`#${id}`), false, id);
  await page.keyboard.press('Control+k');
  assert.equal(await run(() => document.getElementById('palette').open), false);
  assert.deepEqual(errors, []);
});
test('primaire : toucher un petit os de la main explique la main ; la réponse reste dans les mots du niveau', async () => {
  const { page } = open[0], run = (fn, arg) => page.evaluate(fn, arg);
  const name = await run(() => { const { concepts, choose } = window.atlas; choose(concepts.find(c => c.en === 'heart') || concepts.find(c => c.main)); return document.getElementById('name').textContent; });
  assert.equal(name, 'Le cœur');
  assert.match(await page.textContent('#card'), /comme une pompe/);
  assert.equal(await page.isVisible('#latin'), false);
  assert.equal(await run(() => { const { meta, conceptOfPart } = window.atlas, c = conceptOfPart(meta.parts.findIndex(p => p.en === 'right scaphoid')); return c.card.title + c.els.length; }), 'Les os de la main16');
  const bend = await run(async () => (await window.atlas.ask('qui plie le coude ?')).lines);
  assert.deepEqual(bend.map(l => l[0]), ['Le biceps']);
});
test('primaire : animation, parcours et séance dans les mots du niveau', async () => {
  const s = open[0], run = (fn, arg) => s.page.evaluate(fn, arg);
  await run(() => window.atlas.startPhysiology('digestion'));
  assert.equal(await s.page.textContent('#physio-phase'), 'La bouche');
  await run(() => window.atlas.startPhysiology('infarctus'));
  assert.equal(await s.page.textContent('#physio-phase'), 'La bouche'); // un cas clinique ne s'ouvre pas
  await run(() => window.atlas.setMode('body').then(() => window.atlas.reset()));
  await run(() => document.getElementById('physio-quit')?.click());
  await s.page.click('#kid-play');
  await s.page.locator('#games .missions button').first().click();
  assert.match(await s.page.textContent('#tour-title'), /Je mange/);
  await run(() => { window.atlas.reset(); document.getElementById('btn-seance').click(); });
  await s.page.locator('#quiz').waitFor();
  const kinds = new Set();
  for (let i = 0; i < 10; i++) { kinds.add((await s.page.textContent('#quiz-kind')).split(' ')[0]); await s.page.locator('#quiz-choices button').first().click(); await s.page.click('#quiz-next'); }
  assert.deepEqual([...kinds].sort(), ['Comprendre', 'Nommer']);
  assert.deepEqual(s.errors, []);
});
test('chaque animation du niveau s’ouvre, sur les deux niveaux', async () => {
  for (const level of ['primaire', 'college']) {
    const s = level === 'primaire' ? open[0] : await at('college'), run = (fn, arg) => s.page.evaluate(fn, arg);
    const ids = await run(() => window.atlas.meta.physiology.filter(p => p.id !== 'ovocyte').map(p => [p.id, p.phases[0].title]));
    for (const [id, first] of ids) { await run(i => window.atlas.startPhysiology(i), id); assert.equal(await s.page.textContent('#physio-phase'), first, `${level} ${id}`); }
    assert.deepEqual(s.errors, [], level);
  }
});
test('collège : cas adapté, fiche complète à la demande, atelier', async () => {
  const s = open.at(-1), run = (fn, arg) => s.page.evaluate(fn, arg);
  await run(() => document.getElementById('physio-quit')?.click());
  await run(() => { const { concepts, choose } = window.atlas; choose(concepts.find(c => c.en === 'liver')); });
  assert.match(await s.page.textContent('#card'), /plus gros organe interne/);
  assert.equal(await s.page.isVisible('#landmarks'), false);
  await s.page.locator('#card button', { hasText: 'Voir la fiche complète' }).click();
  assert.equal(await s.page.isVisible('#landmarks'), true);
  await run(() => { const { concepts, choose } = window.atlas; choose(concepts.find(c => c.en === 'spleen')); });
  assert.equal(await s.page.isVisible('#landmarks'), false);
  assert.deepEqual(s.errors, []);
});
test('changer de niveau, verrouiller, refuser un mauvais code', async () => {
  const s = open.at(-1), { page } = s, run = (fn, arg) => page.evaluate(fn, arg);
  await page.click('#btn-look');
  await page.click('#level-lock');
  await page.fill('#lock-code', '4321');
  await page.locator('#lock-form .primary').click();
  await page.waitForFunction(() => document.getElementById('level-lock').textContent === 'Retirer le verrou');
  assert.ok(!(await run(() => localStorage.getItem('anatomia.verrou'))).includes('4321'));
  await page.click('#level-pick [data-level="universite"]');
  await page.fill('#lock-code', '0000');
  await page.locator('#lock-form .primary').click();
  await page.waitForTimeout(500);
  assert.equal(await run(() => window.atlas.level), 'college');
  await page.click('#level-pick [data-level="universite"]');
  await page.fill('#lock-code', '4321');
  await Promise.all([page.waitForEvent('load'), page.locator('#lock-form .primary').click()]);
  await page.waitForFunction(() => window.atlas?.studio);
  assert.equal(await run(() => window.atlas.level), 'universite');
  assert.match(await run(() => window.atlas.concepts.find(c => c.en === 'right femur').fr), /^fémur droit$/);
});
