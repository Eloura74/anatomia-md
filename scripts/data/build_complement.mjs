// Complete le corps masculin avec des pieces de Z-Anatomy (CC BY-SA 4.0), dessinees sur le meme corps BodyParts3D.
// usage : node build_complement.mjs <dossier des exports de fbx_export.py> [assets/anatomy/body]
//
// La source est le meme sujet, agrandi de 3,3 % : une similitude la ramene dans notre repere. Elle est calee sur 72 os
// (points les plus proches, 20 % des plus eloignes ecartes) : ecart median 0,29 mm, 9 points sur 10 sous 2,1 mm. Les pieces de
// l'atlas d'origine ne sont jamais touchees : elles gardent leur place dans les fichiers, et leur numero.
import fs from 'node:fs';
import path from 'node:path';
import { MeshoptSimplifier, MeshoptEncoder, pack } from './hra.mjs';
import { PATHS } from '../lib/paths.mjs';

const [sourceDir, bodyDir = PATHS.body] = process.argv.slice(2);
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);
const FIT = { k: 0.967919, m: [0.967919, 0.000121, -0.000012, -0.000121, 0.967919, -0.00024, 0.000012, 0.00024, 0.967919], t: [-0.000688, -0.012666, 0.098177] };
const ERROR = 0.0004; // ecart maximal admis a la simplification, en metres
export const LIGAMENTS = 8, LYMPH = 9;

const rows = name => fs.readFileSync(path.join(PATHS.lexique, name), 'utf8').split(/\r?\n/).filter(l => l && !l.startsWith(';')).map(l => l.split('\t'));
const meta = JSON.parse(fs.readFileSync(path.join(bodyDir, 'atlas.json')));
// Reprise a zero : l'atlas d'origine, sans complement.
meta.parts = meta.parts.filter(p => !p.x);
meta.groups = meta.groups.filter(g => !g.x);
const bins = {};
for (const layer of Object.keys(meta.files)) {
  const own = meta.parts.filter(p => p.layer === Number(layer));
  if (own.length) bins[layer] = [fs.readFileSync(path.join(bodyDir, meta.files[layer].name)).subarray(0, Math.max(...own.map(p => p.mesh.io + p.mesh.il)))];
  else { fs.rmSync(path.join(bodyDir, meta.files[layer].name)); delete meta.files[layer]; }
}
const size = layer => (bins[layer] ||= []).reduce((n, b) => n + b.length, 0);

// Couche et categorie (couleur) d'une piece.
function place(file, en) {
  if (file.startsWith('Cardio')) return /\bveins?\b|venous|sinus/.test(en) ? [4, 6] : [3, 5];
  if (file.startsWith('Lymphoid')) return [LYMPH, 17];
  if (file.startsWith('Joints')) return [LIGAMENTS, /menisc(us|i)$|labrum|disc|symphysis/.test(en) ? 3 : 4];
  if (file.startsWith('Nervous')) return /lacrimal/.test(en) ? [6, 14] : [5, 7];
  if (file.startsWith('Muscular')) return /bursa|sheath|retinaculum|aponeurosis|ligament|arch$|tendinous ring/.test(en) ? [LIGAMENTS, 4] : [1, 1];
  if (file.startsWith('Skeletal')) return [2, 3];
  return [6, 14];
}

// Accord du cote avec le premier nom : « artere femorale droite », « branche profonde du nerf radial (cote droit) ».
const FEMININE = /^(artère|veine|branche|racine|division|partie|capsule|bourse|gaine|glande|membrane|corde|zone|arcade|tonsille|tente|aponévrose|muqueuse)/, PLURAL = /^(\S+s|\S+x)(?= )/;
export function sided(fr, side) {
  if (!side) return fr;
  const word = side === 'L' ? 'gauche' : 'droit';
  if (/ (de|du|des|d'|à)\b|,| de l'| d'/.test(fr)) return `${fr} (côté ${word})`;
  const plural = /^(artères|veines|branches|nerfs|ligaments|nœuds|bourses|capsules|gaines|ganglions|racines)/.test(fr);
  return `${fr} ${side === 'L' ? 'gauche' : FEMININE.test(fr) ? 'droite' : 'droit'}${plural ? 's' : ''}`;
}

const table = rows('complement_fr.tsv'), files = {}, taken = new Set(meta.parts.map(p => p.en));
for (const file of new Set(table.map(r => r[0]))) {
  const items = JSON.parse(fs.readFileSync(path.join(sourceDir, `${file}.json`))), data = fs.readFileSync(path.join(sourceDir, `${file}.bin`));
  files[file] = items.filter(i => i.type === 'MESH' && i.t).map(i => ({ ...i, data }));
}
// Le cote ecrit dans la source est controle par la position : la gauche du sujet est du cote des x positifs. Une paire nommee a l'envers
// (ligament temporomandibulaire lateral) est remise a l'endroit. Le nerf vague droit passe a gauche dans l'abdomen : son nom est juste.
const CROSSED = new Set(['vagus nerve']), swapped = [];
const middle = item => { let x = 0; for (let v = 0; v < item.v; v++) x += item.data.readFloatLE(item.vo + v * 12); return x / item.v; };
let before = 0, after = 0, worst = 0;
for (const [file, source, en, fr] of table) {
  const mine = files[file].filter(i => i.name.replace(/\.[lr]$/, '') === source);
  if (!mine.length) throw new Error(`Piece absente de la source : ${file}, ${source}`);
  const [l, r] = ['.l', '.r'].map(end => mine.find(i => i.name.endsWith(end)));
  const wrong = l && r && middle(l) < middle(r) && !CROSSED.has(en);
  if (wrong) swapped.push(en);
  for (const item of mine) {
    const slice = (at, n) => item.data.buffer.slice(item.data.byteOffset + at, item.data.byteOffset + at + n);
    const raw = new Float32Array(slice(item.vo, item.v * 12)), index = new Uint32Array(slice(item.to, item.t * 12)), p = new Float32Array(raw.length);
    for (let v = 0; v < raw.length; v += 3) {
      const x = raw[v], y = raw[v + 2], z = -raw[v + 1]; // Z vers le haut -> Y vers le haut
      for (let a = 0; a < 3; a++) p[v + a] = FIT.m[a] * x + FIT.m[3 + a] * y + FIT.m[6 + a] * z + FIT.t[a];
    }
    // Une moitie de paire est parfois livree sans suffixe : son cote est celui de sa position.
    let side = /\.l$/.test(item.name) ? 'L' : /\.r$/.test(item.name) ? 'R' : '';
    if (!side && mine.length > 1) { let x = 0; for (let v = 0; v < p.length; v += 3) x += p[v]; side = x > 0 ? 'L' : 'R'; }
    if (wrong) side = side === 'L' ? 'R' : 'L';
    const name = (side ? (side === 'L' ? 'left ' : 'right ') : '') + en;
    if (taken.has(name)) throw new Error(`Nom deja pris : ${name}`);
    taken.add(name);
    const [layer, cat] = place(file, en);
    // Un vaisseau plus fin que l'ecart admis s'effondrerait : l'ecart est reduit jusqu'a garder sa forme.
    let tris, error, allowed = ERROR;
    do { [tris, error] = MeshoptSimplifier.simplify(index, p, 3, 0, allowed, ['ErrorAbsolute']); allowed /= 2; } while (tris.length < Math.min(index.length, Math.max(36, index.length * 0.14)) && allowed > 1e-6);
    before += index.length / 3; after += tris.length / 3; worst = Math.max(worst, error);
    if (tris.length < 12) throw new Error(`Piece reduite a rien : ${name}`);
    const packed = pack(p, new Uint32Array(tris), size(layer));
    bins[layer].push(...packed.chunks);
    meta.parts.push({ id: `ZA_${item.name.replace(/[^A-Za-z0-9.]+/g, '_')}`, en: name, fr: sided(fr, side), cat, layer, x: 1, src: 'z', mesh: packed.mesh });
  }
}

const base = en => en.replace(/^(left|right) /, '');
for (const [en, fr, layer, pairs, rule] of rows('complement_groupes.tsv')) {
  // Les pieces d'origine du meme systeme en font partie aussi : la veine splenique complete le systeme porte.
  const test = new RegExp(rule), all = meta.parts.flatMap((p, i) => (p.layer === Number(layer) && test.test(base(p.en)) ? [i] : []));
  if (all.length < 2) throw new Error(`Ensemble vide : ${en}`);
  const add = (name, french, els) => { if (taken.has(name)) throw new Error(`Nom deja pris : ${name}`); if (els.length > 1) { taken.add(name); meta.groups.push({ id: `ZG_${name.replace(/[^A-Za-z0-9]+/g, '_')}`, en: name, fr: french, els, x: 1 }); } };
  add(en, fr, all);
  if (pairs === 'S') for (const side of ['left', 'right']) {
    const word = side === 'left' ? 'gauche' : 'droit';
    add(`${side} ${en}`, `${fr} (côté ${word})`, all.filter(i => !/^(left|right) /.test(meta.parts[i].en) || meta.parts[i].en.startsWith(side)));
  }
}

for (const [layer, chunks] of Object.entries(bins)) {
  const out = Buffer.concat(chunks), name = `layer${layer}.bin`;
  fs.writeFileSync(path.join(bodyDir, name), out);
  meta.files[layer] = { name, bytes: out.length };
}
const extra = meta.parts.filter(p => p.x);
meta.stats = { ...meta.stats, parts: meta.parts.length, complement: { pieces: extra.length, triangles: after } };
fs.writeFileSync(path.join(bodyDir, 'atlas.json'), JSON.stringify(meta));
console.log('Cotes corriges :', swapped.join(', ') || 'aucun');
console.log({ pieces: extra.length, ensembles: meta.groups.filter(g => g.x).length, avant: before, triangles: after, ecartMaxMm: +(worst * 1000).toFixed(2) });
console.log(Object.fromEntries(Object.entries(meta.files).map(([l, f]) => [l, `${Math.round(f.bytes / 1024)} Ko, +${extra.filter(p => p.layer === Number(l)).length}`])));
