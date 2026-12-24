// Test de fluidite : le calcul et la decision, sans navigateur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize, feel, recommend, isSoftware } from '../../web/src/features/performance/stats.js';

const every = (ms, n) => Array.from({ length: n }, (_, i) => i * ms);

test('images par seconde : la mediane, et les plus lentes a part', () => {
  const times = every(10, 90);
  for (let i = 0, t = times.at(-1); i < 10; i++) times.push(t += 50);
  const out = summarize(times);
  assert.equal(out.fps, 100);
  assert.equal(out.low, 20);
  assert.equal(summarize([0]), null);
  assert.equal(summarize([0, 500, 1000, 1500]).fps, 2);
  assert.equal(summarize([0, 2500, 5000, 7500]).fps, 0.4);
});

test('le mode econome n est retenu que s il apporte un gain net', () => {
  assert.equal(recommend({ fps: 60 }, null), 'auto');
  assert.equal(recommend({ fps: 20 }, { fps: 45 }), 'eco');
  assert.equal(recommend({ fps: 20 }, { fps: 21 }), 'auto');
  assert.deepEqual([feel(60), feel(30), feel(12)], ['Fluide', 'Correct', 'Lent']);
  assert.equal(isSoftware('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)'), true);
  assert.equal(isSoftware('ANGLE (NVIDIA GeForce RTX 3060)'), false);
});
