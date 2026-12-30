import test from 'node:test';
import assert from 'node:assert/strict';
import { pdf } from '../../web/src/features/plate/pdf.js';
import { deepest, encode, decode } from '../../web/src/engine/tracer.js';
import { DataUtils } from 'three';

test('PDF : une page par image, table des objets exacte', () => {
  const jpeg = new Uint8Array([255, 216, 255, 217]), bytes = pdf([{ jpeg, width: 10, height: 20 }, { jpeg, width: 10, height: 20 }], [595.28, 841.89], 'Œil (muet)');
  const text = Buffer.from(bytes).toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4') && text.trimEnd().endsWith('%%EOF'));
  assert.match(text, /\/Count 2 /);
  assert.match(text, /<FEFF0152/);
  const start = Number(text.match(/startxref\n(\d+)/)[1]);
  assert.equal(text.slice(start, start + 4), 'xref');
  text.slice(start).split('\n').filter(l => / 00000 n/.test(l)).forEach((line, i) => assert.ok(text.slice(Number(line.slice(0, 10))).startsWith(`${i + 1} 0 obj`), `objet ${i + 1}`));
});

test('point d’une etiquette : toujours dans la piece, au plus large', () => {
  // Une piece en L : son centre geometrique tombe dehors.
  const w = 20, h = 20, ids = new Uint16Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < 7 || y < 2) ids[y * w + x] = 5;
  ids[19 * w + 19] = 9;
  const [big, small] = deepest(ids, w, h);
  assert.equal(big.id, 5);
  assert.equal(ids[big.at], 5);
  assert.ok(big.at % w >= 2 && big.at % w <= 4 && Math.floor(big.at / w) > 3, String(big.at));
  assert.equal(small.id, 9);
});

test('numero de piece : juste au-dela de 2048, malgre le demi-flottant', () => {
  for (let id = 0; id <= 4000; id++) assert.equal(decode(DataUtils.fromHalfFloat(DataUtils.toHalfFloat(encode(id)))), id);
});
