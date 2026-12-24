// Realite virtuelle et augmentee : le placement du modele dans la piece.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rigFor, inRoom, startPose, clampSize } from '../../web/src/features/xr/placement.js';

const close = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} != ${b}`));
const body = { min: [-0.4, 0.02, -0.2], max: [0.4, 1.72, 0.2] };

test('le point choisi du modele apparait au point choisi de la piece', () => {
  for (const [size, yaw] of [[1, 0], [0.35, 1.2], [3, -2.5]]) {
    const place = { anchor: [0.5, 0.8, -1.2], pivot: [0, 0.02, 0.1], size, yaw };
    close(inRoom(place.pivot, rigFor(place)), place.anchor);
    // Une unite du modele mesure bien size metres dans la piece.
    const rig = rigFor(place), a = inRoom([0, 0, 0], rig), b = inRoom([1, 0, 0], rig);
    assert.ok(Math.abs(Math.hypot(...a.map((v, i) => v - b[i])) - size) < 1e-9);
  }
});

test('grandeur nature en casque, maquette en realite augmentee, organe a portee de main', () => {
  const vr = startPose('body', false, body);
  assert.equal(vr.size, 1);
  assert.equal(vr.anchor[1], 0);
  const ar = startPose('body', true, body);
  assert.ok(Math.abs((body.max[1] - body.min[1]) * ar.size - 0.6) < 1e-9);
  const heart = startPose('organ', false, { min: [-0.06, -0.07, -0.05], max: [0.06, 0.07, 0.05] });
  assert.ok(Math.abs(0.14 * heart.size - 0.4) < 1e-9);
  assert.equal(clampSize(99, 1), 8);
});
