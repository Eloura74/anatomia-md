// Corps feminin : peau pleine, l'interieur n'est pas dessine ; coupe, transparence ou selection le rendent. Rien n'est supprime.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let s;
before(async () => {
  s = await session();
  await s.load();
  await s.page.evaluate(() => { localStorage.setItem('anatomia.corps', 'f'); localStorage.setItem('anatomia.corps.vu', '1'); });
  await s.page.reload();
  await s.page.waitForFunction(() => window.atlas?.studio && !window.atlas.viewer.loading);
  await s.page.evaluate(() => document.querySelector('#intro[open]')?.close());
});
after(async () => { await s?.close(); });
const run = (fn, arg) => s.page.evaluate(fn, arg);
const shown = () => run(() => { const { viewer, meta } = window.atlas, on = meta.parts.filter((p, i) => viewer.parts[i].mesh.visible); return { drawn: on.filter(p => p.src === 'mh').map(p => p.en).sort(), inner: on.filter(p => p.src !== 'mh').length, all: viewer.parts.filter(Boolean).length }; });
const set = (key, value) => run(([k, v]) => { Object.assign(k === 'clip' ? window.atlas.state.clip : window.atlas.state, k === 'clip' ? { axis: v } : { [k]: v }); window.atlas.refresh(); }, [key, value]);

test('silhouette pleine : peau, cheveux, sourcils et yeux seulement', async () => {
  await run(() => window.atlas.preset(window.atlas.PRESETS.find(p => p.name === 'Silhouette')));
  const got = await shown();
  assert.deepEqual(got.drawn, ['eyeball', 'set of eyebrows', 'set of head hairs', 'skin']);
  assert.equal(got.inner, 0);
  assert.ok(got.all > 1000, 'toutes les pieces restent chargees');
});
test('coupe, vue eclatee : l interieur revient, les yeux dessines s effacent', async () => {
  for (const [key, on, off] of [['clip', 2, 0], ['explode', 0.5, 0]]) {
    await set(key, on);
    const got = await shown();
    assert.ok(got.inner > 500, `${key} ${got.inner}`);
    assert.ok(!got.drawn.includes('eyeball'));
    await set(key, off);
  }
  assert.equal((await shown()).inner, 0);
});
test('peau transparente, puis un os choisi par son nom', async () => {
  await run(() => window.atlas.preset(window.atlas.PRESETS[0]));
  assert.ok((await shown()).inner > 500);
  await run(() => window.atlas.preset(window.atlas.PRESETS.find(p => p.name === 'Silhouette')));
  await run(() => window.atlas.choose(window.atlas.concepts.find(c => c.en === 'left femur')));
  assert.ok((await shown()).inner > 500);
});
test('les quatre rendus compilent', async () => {
  await run(() => { window.atlas.reset?.(); window.atlas.preset(window.atlas.PRESETS.find(p => p.name === 'Silhouette')); });
  for (const name of ['holo', 'xray', 'lumiere', 'classic']) {
    await run(x => { window.atlas.viewer.setStyle(x); window.atlas.viewer.render(false); }, name);
    await s.page.waitForTimeout(300);
  }
  assert.deepEqual(s.errors, []);
});
