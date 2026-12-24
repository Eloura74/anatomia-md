import test from 'node:test';
import assert from 'node:assert/strict';
import { section, area } from '../../web/src/features/slices/section.js';

// Cube de cote 2 centre a l'origine.
const position = [-1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1];
const index = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 1, 2, 6, 1, 6, 5, 0, 4, 7, 0, 7, 3];

test('la coupe d un cube est un carre ferme, sur chaque axe', () => {
  for (const [axis, u, v] of [[0, 2, 1], [1, 0, 2], [2, 0, 1]]) {
    const loops = section(position, index, axis, 0.25, u, v);
    assert.equal(loops.length, 1);
    assert.ok(Math.abs(area(loops[0]) - 4) < 1e-9, String(area(loops[0])));
  }
});

test('un plan hors du maillage ne coupe rien', () => {
  assert.deepEqual(section(position, index, 1, 3, 0, 2), []);
});
