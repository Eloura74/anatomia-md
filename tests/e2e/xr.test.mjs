// Realite virtuelle et augmentee contre un casque simule (IWER, de Meta). Ce n'est pas un essai sur materiel.
// IWER n'est pas une dependance du projet : sans lui, ces essais sont sautes (npm i --no-save iwer).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { session } from './parcours.mjs';

const require = createRequire(import.meta.url);
let iwer = null;
try { iwer = path.join(path.dirname(require.resolve(process.env.IWER || 'iwer')), '../build/iwer.min.js'); } catch { /* non installe */ }
const skip = iwer ? false : 'IWER absent';

let s;
before(async () => {
  if (skip) return;
  s = await session();
  await s.page.addInitScript({ path: iwer });
  await s.page.addInitScript(() => {
    window.headset = new window.IWER.XRDevice(window.IWER.metaQuest3);
    window.headset.installRuntime({ forceInstall: true });
  });
  await s.load();
});
after(async () => { await s?.close(); });
const run = (fn, arg) => s.page.evaluate(fn, arg);
const frames = () => s.page.waitForTimeout(1500);

// Braque la manette droite vers un point de la piece et presse la gachette.
async function shoot(target) {
  await run(([x, y, z]) => {
    const hand = window.headset.controllers.right;
    hand.position.set(0.2, 1.3, -0.1);
    const d = [x - 0.2, y - 1.3, z + 0.1], n = Math.hypot(...d);
    const [dx, dy, dz] = d.map(v => v / n);
    // Rotation qui amene l'axe -z de la manette sur la direction voulue.
    const q = [dy, -dx, 0, 1 - dz], l = Math.hypot(...q);
    hand.quaternion.set(...q.map(v => v / l));
  }, target);
  await frames();
  await run(() => window.headset.controllers.right.updateButtonValue('trigger', 1));
  await frames();
  await run(() => window.headset.controllers.right.updateButtonValue('trigger', 0));
  await frames();
}

test('les boutons apparaissent quand un casque est la', { skip }, async () => {
  await s.page.click('#btn-look');
  assert.equal(await s.page.locator('#xr-vr').isVisible(), true);
  assert.equal(await s.page.locator('#xr-ar').isVisible(), true);
});

test('en casque : corps grandeur nature, designation a la manette, retour a l ecran', { skip }, async () => {
  const camera = () => run(() => window.atlas.viewer.camera.position.toArray().map(v => v.toFixed(2)));
  const before = await camera();
  await s.page.click('#xr-vr');
  await s.page.waitForFunction(() => window.atlas.xrSession() && window.atlas.viewer.renderer.xr.isPresenting);
  await frames();
  assert.equal(await run(() => window.atlas.xrSession().rig.scale.x), 1);
  await shoot([0, 1.25, -1.4]); // la poitrine
  assert.ok(await run(() => window.atlas.state.selection.size) > 0, 'une structure est designee');
  assert.equal(await run(() => window.atlas.xrSession().tag.mesh.visible), true);
  await run(() => window.atlas.xrSession().session.end());
  await s.page.waitForFunction(() => !window.atlas.xrSession());
  assert.deepEqual(await camera(), before);
  assert.equal(await run(() => window.atlas.viewer.renderer.xr.isPresenting), false);
});

test('en realite augmentee : maquette, fond transparent', { skip }, async () => {
  await run(() => window.atlas.startXR('ar'));
  await s.page.waitForFunction(() => window.atlas.xrSession());
  await frames();
  assert.equal(await run(() => window.atlas.viewer.scene.background), null);
  assert.ok(await run(() => window.atlas.xrSession().rig.scale.x) > 2, 'maquette');
  await run(() => window.atlas.xrSession().session.end());
  await s.page.waitForFunction(() => !window.atlas.xrSession());
});

test('un organe en casque', { skip }, async () => {
  await run(() => window.atlas.setMode('studio', 'coeur'));
  await run(() => window.atlas.startXR('vr'));
  await s.page.waitForFunction(() => window.atlas.xrSession());
  await frames();
  await shoot([0, 1.2, -0.7]);
  assert.ok(await run(() => window.atlas.studio.state.selection.size) > 0);
  await run(() => window.atlas.xrSession().session.end());
});

test('aucune erreur dans la console', { skip }, () => assert.deepEqual(s.errors, []));
