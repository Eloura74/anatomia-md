// Stabilite de la camera, image par image, sans regarder d'image : l'horloge des images est simulee (60 par seconde) et
// la camera est relevee au moment exact ou chaque image est dessinee.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let s;
before(async () => { s = await session(); await s.load(); await s.page.waitForFunction(() => window.atlas?.studio && !window.atlas.viewer.loading); });
after(async () => { await s?.close(); });

// Joue une animation et releve position, visee, quaternion et matrice de chaque image dessinee.
const film = (id, { frames, jitter = 0 }) => s.page.evaluate(async ({ id, frames, jitter }) => {
  const { viewer } = window.atlas, native = window.requestAnimationFrame.bind(window), draw = viewer.render, queue = [], log = [];
  window.requestAnimationFrame = cb => { queue.push(cb); return 0; };
  await new Promise(done => native(() => native(done)));
  viewer.render = () => {
    const { camera } = viewer;
    camera.updateMatrixWorld();
    log.push({ p: camera.position.toArray(), q: camera.quaternion.toArray(), t: viewer.controls.target.toArray(), m: [...camera.matrixWorld.elements], flight: !!viewer.flight, now });
  };
  let now = performance.now(), n = 0;
  const step = ms => { now += ms; for (const cb of queue.splice(0)) cb(now); };
  await window.atlas.startPhysiology(id);
  const list = [];
  for (; n < frames; n++) {
    // Durees d'image inegales, comme sur un vrai ecran charge.
    const ms = 1000 / 60 * (jitter && n % 7 === 0 ? 1 + jitter : 1), had = log.length;
    step(ms);
    if (log.length > had) list.push({ ...log.at(-1), ms });
  }
  document.getElementById('physio-quit').click();
  viewer.render = draw; window.requestAnimationFrame = native; queue.splice(0).forEach(cb => native(cb));
  return list;
}, { id, frames, jitter });

const sub = (a, b) => a.map((x, i) => x - b[i]), len = a => Math.hypot(...a), dot = (a, b) => a.reduce((n, x, i) => n + x * b[i], 0);
function measure(list) {
  let aim = 0, back = 0, jerk = 0, rush = 0, turn = 0, matrix = 0, prev = null;
  list.forEach((f, i) => {
    // Ecart entre l'axe de la camera et la direction de la cible, dans la meme image (radians).
    const want = sub(f.t, f.p), far = len(want), axis = [-f.m[8], -f.m[9], -f.m[10]];
    const cross = [axis[1] * want[2] - axis[2] * want[1], axis[2] * want[0] - axis[0] * want[2], axis[0] * want[1] - axis[1] * want[0]];
    aim = Math.max(aim, len(cross) / far);
    matrix = Math.max(matrix, len(sub(f.m.slice(12, 15), f.p)));
    if (!i) return;
    const g = list[i - 1], v = sub(f.p, g.p).map(x => x / f.ms * 1000 / far);
    // 4 x le sinus moitie : angle entre deux quaternions successifs.
    turn = Math.max(turn, 2 * len(sub(f.q, g.q.map(x => x * Math.sign(dot(f.q, g.q) || 1)))) / f.ms * 1000);
    if (prev) {
      // Un vol accelere et freine volontairement ; en dehors, la vitesse ne doit presque pas varier.
      const change = len(sub(v, prev));
      if (f.flight || g.flight) rush = Math.max(rush, change); else jerk = Math.max(jerk, change);
      if (len(v) > 0.002 && len(prev) > 0.002 && dot(v, prev) < 0) back++;
    }
    prev = v;
  });
  return { images: list.length, aim, back, jerk, rush, turn, matrix };
}

for (const id of ['vivant', 'pouls', 'voyage', 'infarctus']) {
  test(`${id} : aucune vibration sur 20 secondes simulees`, async t => {
    const all = await film(id, { frames: 1200, jitter: 1.5 }), m = measure(all);
    t.diagnostic(JSON.stringify(m));
    assert.ok(m.images > 1000, 'la vue doit etre redessinee en continu');
    assert.ok(m.matrix < 1e-9, 'matrice et position d une meme image');
    assert.ok(m.aim < 1e-6, `visee en retard d'une image : ${m.aim}`);
    assert.equal(m.back, 0, 'aller-retour d une image a l autre');
    assert.ok(m.jerk < 0.02, `saut de vitesse en travelling : ${m.jerk}`);
    assert.ok(m.rush < 1.5, `saut de vitesse pendant un vol : ${m.rush}`);
  });
}

test('aucune erreur dans la console', () => assert.deepEqual(s.errors, []));
