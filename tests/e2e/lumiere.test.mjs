// Rendu « Lumiere » : animations du corps entier, sur les deux corps, puis retour exact au rendu choisi.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let s;
before(async () => { s = await session(); await s.load(); });
after(async () => { await s?.close(); });
const run = (fn, arg) => s.page.evaluate(fn, arg);
const ready = () => s.page.waitForFunction(() => window.atlas?.studio && !window.atlas.viewer.loading);
const style = () => run(() => window.atlas.viewer.style);
const skinShown = () => run(() => { const { viewer, meta } = window.atlas; return viewer.parts[meta.parts.findIndex(p => p.en === 'skin')].mesh.visible; });
// Un materiau qui ne compile pas laisse un ecran noir sans arreter la page : three le signale dans la console.
const list = () => s.page.locator('#physio-list button').evaluateAll(all => all.map(b => b.dataset.physio));

test('homme : chaque animation passe en lumiere, enveloppe visible, puis tout revient', async () => {
  await ready();
  for (const id of ['voyage', 'vivant', 'pouls', 'cerveau']) {
    await run(x => window.atlas.startPhysiology(x), id);
    assert.equal(await style(), 'lumiere', id);
    assert.equal(await skinShown(), true, id);
    await s.page.waitForTimeout(700);
    await s.page.click('#physio-quit');
    assert.equal(await style(), 'classic');
  }
  assert.equal(await skinShown(), false);
  assert.ok(!(await list()).includes('ovocyte'));
});

test('bouton Lumiere : coupe et retenu', async () => {
  await run(() => window.atlas.startPhysiology('vivant'));
  await s.page.click('#physio-light');
  assert.equal(await style(), 'classic');
  await s.page.click('#physio-quit');
  await run(() => window.atlas.startPhysiology('vivant'));
  assert.equal(await style(), 'classic');
  await s.page.click('#physio-light');
  assert.equal(await style(), 'lumiere');
  await s.page.click('#physio-quit');
});

test('voyage : les plans changent les pieces montrees', async () => {
  const count = () => run(() => window.atlas.viewer.parts.filter(p => p?.mesh.visible).length);
  await s.page.click('#tab-mouvement');
  await s.page.click('#btn-voyage');
  const skin = await count();
  await s.page.click('#physio-next');
  assert.ok(await count() > skin + 100);
  await s.page.click('#physio-quit');
});

test('femme : corps vivant et trajet de l ovocyte ; les os tiennent dans la peau', async () => {
  await run(() => { localStorage.setItem('anatomia.corps', 'f'); localStorage.setItem('anatomia.corps.vu', '1'); });
  await s.page.reload();
  await ready();
  const ids = await list();
  for (const id of ['voyage', 'vivant', 'circulation', 'pouls', 'cerveau', 'ovocyte']) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes('respiration'));
  await run(() => window.atlas.startPhysiology('ovocyte', 1));
  assert.ok(await run(() => window.atlas.viewer.flow.particles.length) > 20);
  await s.page.click('#physio-quit');
  const box = en => run(name => { const m = window.atlas.meta.parts.find(p => p.en === name).mesh; return [m.min, m.max]; }, en);
  const [low, high] = await box('skin');
  for (const en of ['skull', 'left humerus', 'right humerus', 'left forearm bones', 'right forearm bones', 'left hand bones', 'right hand bones', 'left foot bones', 'right foot bones']) {
    const [a, b] = await box(en);
    for (let k = 0; k < 3; k++) assert.ok(a[k] >= low[k] - 0.003 && b[k] <= high[k] + 0.003, `${en} depasse`);
  }
});

test('qualite economique : le corps est montre en entier, en lumiere comme en hologramme', async () => {
  await run(() => window.atlas.prefs.set('quality', 'eco'));
  for (const name of ['lumiere', 'holo']) {
    await run(x => window.atlas.viewer.setStyle(x), name);
    assert.ok(await run(() => window.atlas.viewer.shared.uReveal.value > 10), name);
  }
  await run(() => { window.atlas.viewer.setStyle('classic'); window.atlas.prefs.set('quality', 'auto'); });
});

test('aucune erreur dans la console', () => assert.deepEqual(s.errors, []));
