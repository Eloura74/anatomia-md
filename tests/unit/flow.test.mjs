// Ligne centrale d'un conduit : un tube, puis un Y.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { centreTree } from '../../web/src/engine/flow.js';

// 41 anneaux de 12 points, du haut (y = 0,1) vers le bas, refermes sur eux-memes comme les maillages du modele.
const tube = () => {
  const positions = [], index = [];
  for (let r = 0; r <= 40; r++) for (let k = 0; k < 12; k++) positions.push(0.01 * Math.cos(k * Math.PI / 6), 0.1 - r * 0.005, 0.01 * Math.sin(k * Math.PI / 6));
  for (let r = 0; r < 40; r++) for (let k = 0; k < 12; k++) { const a = r * 12 + k, b = r * 12 + (k + 1) % 12; index.push(a, b, a + 12, b, b + 12, a + 12); }
  return [new Float32Array(positions), index];
};

test('tube : la ligne reste a l interieur, du bout de depart a l autre', () => {
  const nodes = centreTree(...tube(), new THREE.Vector3(0, 0.1, 0));
  const main = nodes.filter(n => n.parent >= 0 || n.children.length);
  assert.equal(main.filter(n => n.parent < 0).length, 1);
  assert.ok(main.find(n => n.parent < 0).at.y > 0.08);
  const middle = main.filter(n => Math.abs(n.at.y) < 0.06);
  assert.ok(middle.length > 6);
  for (const n of middle) assert.ok(Math.hypot(n.at.x, n.at.z) < 0.005, `${n.at.x} ${n.at.z}`);
});

test('chaque noeud mene au depart sans boucle', () => {
  const nodes = centreTree(...tube(), new THREE.Vector3(0, 0.1, 0));
  for (let n of nodes) { let steps = 0; while (n.parent >= 0) { n = nodes[n.parent]; assert.ok(++steps < nodes.length); } }
});
