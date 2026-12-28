// La dissolution ne tourne que sur une vraie carte graphique : ici on la force, sinon rien de ceci n'est essaye.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let s;
before(async () => {
  s = await session(); await s.load();
  await s.page.evaluate(() => { let proto = Object.getPrototypeOf(window.atlas.viewer); proto.dissolves = true; });
});
after(async () => { await s?.close(); });
const run = (fn, arg) => s.page.evaluate(fn, arg);

test('organe : une image demandée aussitôt après l’ouverture le montre', async () => {
  const share = await run(async () => {
    const { studio, setMode } = window.atlas, wait = async ok => { while (!ok()) await new Promise(r => setTimeout(r, 20)); };
    await setMode('studio', 'foie');
    await wait(() => studio.organ?.id === 'foie' && document.getElementById('studio-loading').hidden);
    const { viewer } = studio;
    await wait(() => !viewer.flight);
    // L'organe vient d'etre montre : on remet la situation du premier dessin.
    viewer.stepDissolve(performance.now() + 5000);
    const seen = viewer.parts.map(p => p?.mesh.visible);
    viewer.apply(i => ({ shown: false })); viewer.stepDissolve(performance.now() + 5000);
    viewer.apply(i => ({ shown: seen[i], ghost: false, selected: false }));
    viewer.render(true);
    const c = document.createElement('canvas'); c.width = c.height = 200;
    const g = c.getContext('2d'); g.drawImage(viewer.canvas, 0, 0, 200, 200);
    const d = g.getImageData(0, 0, 200, 200).data; let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++;
    return n / 400;
  });
  assert.ok(share > 5, `${share} % de l’image`);
});
test('corps : après une image définitive, rien ne reste à moitié dissous', async () => {
  const left = await run(async () => {
    const { viewer, state, refresh, setMode } = window.atlas;
    await setMode('body');
    viewer.stepDissolve(performance.now() + 5000);
    state.layers[1] = 2; refresh();
    const before = viewer.going.size;
    viewer.render(true);
    return [before, viewer.going.size, viewer.parts.filter(p => p.leaver).length, viewer.parts.filter(p => p.solid.userData.uniforms.uGone.value).length];
  });
  assert.ok(left[0] > 100);
  assert.deepEqual(left.slice(1), [0, 0, 0]);
});
test('aucune erreur de console', () => { assert.deepEqual(s.errors, []); });
