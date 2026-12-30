// Gauche et droite : dans chaque modele, la piece nommee gauche est du cote gauche du sujet (x positif).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { decodePart, ready } from '../../web/src/engine/geometry.js';

await ready();
const data = f => JSON.parse(fs.readFileSync(path.join('public/data', f), 'utf8'));
const middle = (mesh, bytes) => { const p = decodePart(mesh, bytes).attributes.position; let x = 0; for (let i = 0; i < p.count; i++) x += p.getX(i); return x / p.count; };
function check(name, parts, bytesOf, least) {
  const pairs = new Map();
  for (const part of parts) {
    const side = /\bgauche\b/.test(part.fr || '') ? 'left' : /\bdroite?\b/.test(part.fr || '') ? 'right' : null;
    if (!side) continue;
    const key = part.fr.replace(/\b(gauche|droite?)\b/g, '*');
    pairs.set(key, { ...pairs.get(key), [side]: part });
  }
  const full = [...pairs].filter(([, p]) => p.left && p.right);
  assert.ok(full.length >= least, `${name} : ${full.length} paires`);
  // Le nerf vague droit passe a gauche de la ligne mediane dans l'abdomen : son milieu ne dit pas son cote.
  assert.deepEqual(full.filter(([key]) => key !== 'nerf vague *').filter(([, p]) => middle(p.left.mesh, bytesOf(p.left)) <= middle(p.right.mesh, bytesOf(p.right))).map(([key]) => key), [], name);
}
test('deux corps', () => {
  for (const [file, prefix] of [['atlas.json', ''], ['atlas_f.json', 'f_']]) {
    const cache = {};
    check(file, data(file).parts, part => cache[part.layer] ||= new Uint8Array(fs.readFileSync(`public/data/${prefix}layer${part.layer}.bin`)), 300);
  }
});
test('organes detailles', () => {
  for (const organ of data('organs.json').organs) { const bytes = new Uint8Array(fs.readFileSync(`assets/anatomy/organs/organ_${organ.id}.bin`)); check(organ.id, organ.parts, () => bytes, 0); }
});
