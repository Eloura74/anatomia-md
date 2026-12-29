// Version 4.4 : questions, seance du jour, noms anglais, sauvegarde, sections pleines, maillages alleges, dissolution.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { session } from './parcours.mjs';

let s;
before(async () => { s = await session(); await s.load(); await s.page.waitForFunction(() => window.atlas.viewer.lightened, null, { timeout: 200000 }); });
after(async () => { await s?.close(); });
const run = (fn, arg) => s.page.evaluate(fn, arg);
const answer = () => run(() => ({ open: !document.getElementById('answer').hidden, title: document.getElementById('answer-title').textContent, text: document.getElementById('answer-lines').textContent, selected: [...window.atlas.state.selection].map(i => window.atlas.meta.parts[i].en) }));

test('question depuis la recherche : le nerf, ses muscles, et la phrase des fiches', async () => {
  await s.page.fill('#q', 'Quels muscles innerve le nerf médian ?');
  await s.page.locator('#results .question').waitFor();
  await s.page.press('#q', 'Enter');
  await s.page.locator('#answer').waitFor();
  const found = await answer();
  assert.match(found.title, /^Nerf médian : \d+ muscles$/);
  assert.match(found.text, /Nerf médian \(C/);
  assert.ok(found.selected.includes('right pronator quadratus'));
  assert.ok(found.selected.every(n => !/\bleft\b/.test(n)));
});
test('question depuis l’accueil et la palette, puis fermeture par une autre selection', async () => {
  await s.page.click('#answer-close');
  await s.page.fill('#ask-q', 'à quoi sert le pancréas');
  await s.page.press('#ask-q', 'Enter');
  await s.page.waitForFunction(() => document.getElementById('answer-title').textContent === 'Pancréas');
  assert.match((await answer()).text, /insuline/);
  await run(() => window.atlas.choose(window.atlas.concepts.find(c => c.en === 'liver')));
  assert.equal((await answer()).open, false);
  await s.page.keyboard.press('Control+k');
  await s.page.fill('#palette-input', 'qui fléchit le genou ?');
  await s.page.keyboard.press('Enter');
  await s.page.locator('#answer').waitFor();
  assert.ok((await answer()).selected.some(n => /semitendinosus/.test(n)));
});
test('question : chaque ligne est une phrase des fiches', async () => {
  const unknown = await run(async () => {
    const { meta, ask } = window.atlas, pool = JSON.stringify([meta.muscles.list, meta.anatomy.list, meta.cards, meta.supplies]).replace(/\\n/g, ' '), out = [];
    for (const q of ['origine du biceps', 'nerf du grand dorsal', 'à quoi sert le foie', 'quelles artères irriguent le cœur', 'qui étend le poignet gauche']) {
      const found = await ask(q);
      for (const [, text] of found.lines) if (!pool.includes(JSON.stringify(text).slice(1, -1).slice(0, 60))) out.push([q, text]);
    }
    return out;
  });
  assert.deepEqual(unknown, []);
});
test('question : santé, inconnu et rubrique absente sont dits', async () => {
  const [health, nothing, missing] = await run(async () => { const { ask } = window.atlas; return [await ask('j’ai mal au genou'), await ask('recette de crêpes'), await ask('variations du fémur')].map(f => ({ title: f.title, text: f.lines.map(l => l[1]).join(' '), concept: !!f.concept })); });
  assert.match(health.title, /ne répond pas/);
  assert.equal(health.concept, false);
  assert.match(nothing.title, /Aucune structure/);
  assert.match(missing.text, /Aucune fiche/);
});
test('séance du jour : dix questions, bilan et série gardés', async () => {
  await run(() => window.atlas.reset());
  await s.page.click('[data-home="apprendre"]');
  await s.page.click('#btn-seance');
  await s.page.locator('#quiz').waitFor();
  assert.match(await s.page.textContent('#quiz-kind'), /sur 10/);
  for (let i = 0; i < 10; i++) { await s.page.locator('#quiz-choices button').first().click(); await s.page.click('#quiz-next'); }
  const kept = await run(() => Object.values(JSON.parse(localStorage.getItem('anatomia.seances')).days));
  assert.equal(kept.length, 1);
  assert.equal(kept[0].total, 10);
  await s.page.click('#quiz-quit');
  assert.equal(await s.page.textContent('#btn-seance'), 'Refaire une séance');
});
test('noms anglais : fiche, liste, retour au français', async () => {
  await run(() => { window.atlas.choose(window.atlas.concepts.find(c => c.en === 'right femur')); window.atlas.prefs.set('names', 'en'); });
  assert.deepEqual(await run(() => [document.getElementById('name').textContent, document.getElementById('latin').textContent, document.getElementById('name').dataset.fr]), ['Right femur', 'Fémur droit', 'Fémur droit']);
  await run(() => window.atlas.prefs.set('names', 'fr'));
  assert.equal(await s.page.textContent('#name'), 'Fémur droit');
});
test('sections pleines : la selection et le nombre de pieces coupees', async () => {
  const [cut, off, nightly] = await run(() => {
    const { state, viewer, refresh } = window.atlas;
    window.atlas.reset();
    state.layers = state.layers.map(() => 0); state.clip = { axis: 1, position: 0.72, tilt: 0.5, flip: false }; refresh(); viewer.render(false);
    const { count } = viewer.caps;
    window.atlas.prefs.set('render', 'gravure'); viewer.render(false); const other = viewer.caps.group.visible;
    window.atlas.prefs.set('render', 'classic'); state.clip.axis = 0; refresh(); viewer.render(false);
    return [count, viewer.caps.group.visible, other];
  });
  assert.ok(cut > 60, `${cut} pièces`);
  assert.equal(off, false);
  assert.equal(nightly, false);
});
test('maillages allégés : beaucoup moins de triangles en mouvement, tous à l’arrêt', async () => {
  await run(async () => { for (let n = 0; n < 300 && !window.atlas.viewer.lightened; n++) await new Promise(d => setTimeout(d, 200)); });
  const [moving, still, whole] = await run(() => {
    const { viewer } = window.atlas, { info } = viewer.renderer;
    viewer.flight = null;
    info.autoReset = false;
    const count = sharp => { info.reset(); viewer.render(sharp); return info.render.triangles; }, a = count(false), b = count(true);
    info.autoReset = true;
    return [a, b, viewer.parts.every(p => p.mesh.geometry === p.base)];
  });
  assert.ok(moving < still * 0.4, `${moving} contre ${still}`);
  assert.equal(whole, true);
});
test('dissolution : les pieces qui partent s’effacent puis disparaissent vraiment', async () => {
  const [during, after] = await run(async () => {
    const { viewer, state, refresh } = window.atlas;
    viewer.dissolves = true;
    state.layers[1] = 2; refresh();
    const n = viewer.going.size;
    viewer.stepDissolve(performance.now() + 5000);
    viewer.dissolves = undefined;
    return [n, [viewer.going.size, viewer.parts.filter(p => p.leaver).length]];
  });
  assert.ok(during > 100, `${during}`);
  assert.deepEqual(after, [0, 0]);
});
test('sauvegarde : fichier, restauration confirmée, retour en arrière', async () => {
  await run(() => { window.atlas.reset(); localStorage.setItem('anatomia.notes', JSON.stringify({ 'right femur': { text: 'note du PC' } })); });
  await s.page.click('#btn-look');
  const [download] = await Promise.all([s.page.waitForEvent('download'), s.page.click('#data-save')]);
  assert.match(download.suggestedFilename(), /^anatomia-md-sauvegarde-\d{4}-\d\d-\d\d\.json$/);
  const path = await download.path(), saved = JSON.parse(await readFile(path, 'utf8'));
  assert.equal(saved.format, 'anatomia-sauvegarde');
  await run(() => localStorage.setItem('anatomia.notes', '{"liver":{"text":"autre"}}'));
  await s.page.setInputFiles('#data-file', path);
  await s.page.locator('#data-confirm').waitFor();
  assert.match(await run(() => localStorage.getItem('anatomia.notes')), /autre/);
  await Promise.all([s.page.waitForEvent('load'), s.page.click('#data-yes')]);
  await s.page.waitForFunction(() => window.atlas?.studio);
  assert.match(await run(() => localStorage.getItem('anatomia.notes')), /note du PC/);
  await s.page.click('#btn-look');
  await Promise.all([s.page.waitForEvent('load'), s.page.click('#data-undo')]);
  assert.match(await run(() => localStorage.getItem('anatomia.notes')), /autre/);
});
test('aucune erreur de console', () => { assert.deepEqual(s.errors, []); });
