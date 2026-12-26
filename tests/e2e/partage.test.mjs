// Cote a cote, video et valve : controles chiffres.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let s;
before(async () => { s = await session(); await s.load(); await s.page.waitForFunction(() => window.atlas?.studio && !window.atlas.viewer.loading); });
after(async () => { await s?.close(); });
const run = (fn, arg) => s.page.evaluate(fn, arg);
const tap = id => run(x => document.querySelector(x).click(), id);
const slide = T => run(x => { const time = document.getElementById('physio-time'); time.value = x * 1000; time.dispatchEvent(new Event('input')); }, T);

test('cote a cote : deux images differentes, sujet dans chaque moitie, puis retour a une seule vue', async () => {
  await run(() => window.atlas.startPhysiology('infarctus'));
  await slide(3.9);
  await tap('#physio-split');
  await s.page.waitForTimeout(6000);
  assert.ok(await s.page.locator('#split-view').isVisible());
  const got = await run(() => {
    const { viewer } = window.atlas, half = document.getElementById('split-view'), g = document.createElement('canvas');
    // Violet de la zone privee de sang : present a droite seulement.
    const violet = (source, x, w) => { g.width = 200; g.height = 200; const c = g.getContext('2d'); c.clearRect(0, 0, 200, 200); c.drawImage(source, x, 0, w, source.height, 0, 0, 200, 200); const d = c.getImageData(0, 0, 200, 200).data; let n = 0, full = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 20 && d[i] + d[i + 1] + d[i + 2] > 60) full++; if (d[i + 2] > d[i + 1] * 1.6 && d[i] > d[i + 1] * 1.25 && d[i + 2] > 90) n++; } return [n, full]; };
    return { sane: violet(half, 0, half.width), sick: violet(viewer.canvas, half.width, half.width), T: window.atlas.sceneNow().T };
  });
  assert.ok(got.sane[1] > 2000 && got.sick[1] > 2000, JSON.stringify(got));
  assert.ok(got.sick[0] > got.sane[0] + 1000, JSON.stringify(got));
  assert.ok(Math.abs(got.T - 3.9) < 0.05);
  await tap('#physio-split');
  assert.equal(await s.page.locator('#split-view').isVisible(), false);
  assert.equal(await run(() => window.atlas.viewer.twin || null), null);
  // Quitter pendant le partage remet tout en place.
  await tap('#physio-split'); await tap('#physio-quit');
  assert.equal(await run(() => window.atlas.viewer.twin || null), null);
  assert.equal(await run(() => document.body.classList.contains('splitting')), false);
});

test('video : un fichier lisible, avec image et son', async () => {
  await run(() => window.atlas.startPhysiology('fracture'));
  const wait = s.page.waitForEvent('download', { timeout: 120000 });
  await tap('#physio-video');
  await s.page.waitForTimeout(9000);
  await tap('#physio-video');
  const file = await wait, path = await file.path();
  assert.match(file.suggestedFilename(), /^anatomia-fracture-et-consolidation\.(mp4|webm)$/);
  const { statSync, copyFileSync } = await import('node:fs');
  assert.ok(statSync(path).size > 30000, `${statSync(path).size} octets`);
  if (process.env.CAPTURES) copyFileSync(path, `${process.env.CAPTURES}/${file.suggestedFilename()}`);
  await tap('#physio-quit');
});

test('valve : ouverte pendant le remplissage, fermee ensuite ; rompue, un feuillet passe dans l oreillette', async () => {
  const shape = () => run(() => window.atlas.studio.viewer.parts.map(p => { const a = p.mesh.geometry.attributes.position.array; let h = 0; for (let i = 0; i < a.length; i += 5) h = (h * 31 + Math.round(a[i] * 1e6)) | 0; return h; }));
  await run(() => window.atlas.startPhysiology('valve')); await tap('#physio-quit');
  const before = await shape();
  await run(() => window.atlas.startPhysiology('valve'));
  // Etendue de la valve le long de l'axe oreillette-ventricule, vers l'oreillette, a la contraction.
  const reach = T => run(x => { const { scene } = window.atlas.sceneNow(), { viewer } = window.atlas.studio, part = en => viewer.parts[window.atlas.studio.organ.parts.findIndex(p => p.en === en)], v = part('mitral valve'), a = part('left cardiac atrium').box.getCenter(viewer.camera.position.clone()), b = part('heart left ventricle').box.getCenter(viewer.camera.position.clone()), axis = b.sub(a).normalize(); scene.update(x, 1.7 * 0.8); const p = v.mesh.geometry.attributes.position; let low = 9; for (let i = 0; i < p.count; i++) low = Math.min(low, p.getX(i) * axis.x + p.getY(i) * axis.y + p.getZ(i) * axis.z); return low; }, T);
  const sane = await reach(1.5), ill = await reach(3.5), fixed = await reach(6.8);
  assert.ok(sane - ill > 0.004, `${sane} ${ill}`);
  assert.ok(Math.abs(fixed - sane) < 0.001);
  await tap('#physio-quit');
  assert.deepEqual(await shape(), before);
});

test('aucune erreur dans la console', () => assert.deepEqual(s.errors, []));
