import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { oggToCaf, samples } from '../../mobile/caf.mjs';

test('sons iPhone : chaque enregistrement passe en CAF, tailles et duree coherentes', () => {
  const folder = new URL('../../assets/voice/', import.meta.url), names = readdirSync(folder).filter(n => n.endsWith('.opus'));
  assert.ok(names.length > 500);
  for (const name of names) {
    const caf = oggToCaf(readFileSync(new URL(name, folder)));
    assert.equal(caf.toString('latin1', 0, 4), 'caff');
    const parts = {};
    for (let at = 8; at < caf.length;) { const n = Number(caf.readBigInt64BE(at + 4)); parts[caf.toString('latin1', at, at + 4)] = caf.subarray(at + 12, at + 12 + n); at += 12 + n; }
    const { desc, pakt, data } = parts, count = Number(pakt.readBigInt64BE(0)), length = desc.readUInt32BE(20);
    let at = 24, sum = 4, seen = 0;
    while (at < pakt.length) { let n = 0, b; do { b = pakt[at++]; n = n * 128 + (b & 127); } while (b & 128); assert.equal(samples(data.subarray(sum)), length); sum += n; seen++; }
    assert.equal(seen, count, name);
    assert.equal(sum, data.length, name);
    assert.equal(Number(pakt.readBigInt64BE(8)) + pakt.readInt32BE(16) + pakt.readInt32BE(20), count * length, name);
  }
});
