// Pieces ajoutees au corps masculin : systemes, recherche, fiches, sources, niveaux scolaires et animations.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let s;
const loaded = page => page.waitForFunction(() => window.atlas && !window.atlas.viewer.loading, null, { timeout: 180000 });
before(async () => { s = await session({ width: 1200, height: 800 }); await s.load(); await loaded(s.page); });
after(async () => { await s?.close(); });
const run = (fn, arg) => s.page.evaluate(fn, arg);

test('deux nouveaux systemes : leurs vues ne montrent que leurs pieces', async () => {
  for (const [view, layer] of [['Articulations', 8], ['Lymphatique', 9]]) {
    const [own, other] = await run(([name, n]) => {
      const { atlas } = window, { viewer, meta } = atlas;
      atlas.preset(atlas.PRESETS.find(p => p.name === name));
      const solid = meta.parts.filter((p, i) => viewer.parts[i]?.mesh.visible && !viewer.parts[i].ghost);
      return [solid.filter(p => p.layer === n).length, solid.filter(p => ![n, 2].includes(p.layer)).length];
    }, [view, layer]);
    assert.ok(own > 100, `${view} : ${own}`);
    assert.equal(other, 0, view);
  }
});

test('chaque piece ajoutee est chargee, nommee en francais et placee dans le corps', async () => {
  const bad = await run(() => {
    const { viewer, meta } = window.atlas, skin = viewer.parts[meta.parts.findIndex(p => p.en === 'skin')].box.clone().expandByScalar(0.02);
    return meta.parts.filter((p, i) => p.x && (!viewer.parts[i] || !p.fr || !skin.containsBox(viewer.parts[i].box))).map(p => p.en);
  });
  assert.deepEqual(bad, []);
});

test('recherche, fiche et source d une piece ajoutee', async () => {
  await run(() => { const { atlas } = window; atlas.reset(); atlas.choose(atlas.concepts.find(c => c.en === 'right sciatic nerve')); });
  const sheet = await s.page.textContent('#sheet');
  assert.match(sheet, /Nerf sciatique droit/);
  assert.match(sheet, /plexus sacral/);
  assert.match(sheet, /Z-Anatomy/);
  assert.match(sheet, /non relue/);
});

test('une animation d origine ignore les pieces ajoutees, puis tout revient', async () => {
  await run(() => window.atlas.startPhysiology('coude'));
  assert.equal(await run(() => window.atlas.meta.parts.filter((p, i) => p.x && window.atlas.viewer.parts[i].mesh.visible).length), 0);
  await run(() => window.atlas.startPhysiology('avc'));
  const shown = await run(() => window.atlas.meta.parts.filter((p, i) => p.x && window.atlas.viewer.parts[i].mesh.visible).map(p => p.en));
  assert.ok(shown.includes('basilar artery') && shown.every(n => /artery/.test(n)), shown.join(', '));
  await s.page.click('#physio-quit');
  await run(() => window.atlas.preset(window.atlas.PRESETS[0]));
  assert.ok(await run(() => window.atlas.meta.parts.filter((p, i) => p.x && window.atlas.viewer.parts[i].mesh.visible).length) > 1000);
});

test('un ancien lien de vue, a huit systemes, masque les nouveaux', async () => {
  const layers = await run(() => { const { state, refresh } = window.atlas; state.layers = [2, 2, 0, 2, 2, 2, 2, 2]; refresh(); return state.layers; });
  assert.deepEqual(layers.slice(8), [2, 2]);
  assert.deepEqual(s.errors, []);
});

test('college : les pieces ajoutees et les regions ne sont pas proposees', async () => {
  const c = await session({ width: 1200, height: 800 });
  try {
    await c.page.addInitScript(() => localStorage.setItem('anatomia.prefs', JSON.stringify({ level: 'college' })));
    await c.load(); await loaded(c.page);
    await c.page.waitForFunction(() => window.atlas.studio);
    const [parts, named, regions] = await c.page.evaluate(() => [window.atlas.meta.parts.filter((p, i) => p.x && window.atlas.viewer.parts[i]).length,
      window.atlas.concepts.filter(k => /sciatic nerve|lymph node/.test(k.en)).length, document.querySelectorAll('#organ-list [data-id="main"]').length]);
    assert.deepEqual([parts, named, regions], [0, 0, 0]);
    assert.deepEqual(c.errors, []);
  } finally { await c.close(); }
});
