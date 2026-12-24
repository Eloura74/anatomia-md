import test from 'node:test';
import assert from 'node:assert/strict';
import { intervals, outerOnly } from '../../web/src/features/probe/path.js';

const e = (part, distance) => ({ part, distance, entering: true });
const s = (part, distance) => ({ part, distance, entering: false });

test('les impacts deviennent des intervalles ordonnes depuis la surface', () => {
  const out = intervals([e(2, 1.02), s(2, 1.05), e(1, 1.0), s(1, 1.002), s(1, 1.0021), e(3, 1.1)]);
  assert.deepEqual(out.map(i => i.part), [1, 2, 3]);
  assert.ok(Math.abs(out[1].from - 0.02) < 1e-9 && Math.abs(out[1].to - 0.05) < 1e-9);
  assert.equal(out[2].to, null);
  assert.deepEqual(intervals([]), []);
});

test('la peau ne compte qu a l entree et a la sortie', () => {
  const path = intervals([e(0, 0), s(0, 0.005), e(0, 0.04), s(0, 0.2), e(1, 0.01), s(1, 0.03), e(0, 0.21), s(0, 0.215)]);
  assert.deepEqual(outerOnly(path, 0).map(i => [i.part, Math.round(i.from * 1000)]), [[0, 0], [1, 10], [0, 210]]);
});
