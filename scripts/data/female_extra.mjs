// Les deux sources qui completent le corps feminin, ramenees dans le repere du Human Reference Atlas.
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { clean, poseArm, poseFoot, skinProbe } from './female_pose.mjs';

// Repere du scanner (Every Body) -> repere de l'atlas : demi-tour autour de la verticale puis translation.
// Releve sur 466 pieces communes ; l'ecart au tronc est verifie plus bas.
const fromCt = p => {
  for (let i = 0; i < p.length; i += 3) { p[i] = 0.004 - p[i]; p[i + 1] -= 0.869; p[i + 2] = -p[i + 2] - 0.074; }
  return p;
};

// ---- Pieces reconstruites du scanner : nom dans la source -> description.
const BONE = { layer: 2, cat: 2, weight: 'ct_bone' }, ORGAN = { layer: 6, cat: 14, weight: 'ct_organ' };
// Nom anglais, nom francais (* = le cote) et accord du cote : m, f ou pl (masculin pluriel).
const SIDES = { left: ['left', 'L', { m: 'gauche', f: 'gauche', pl: 'gauches' }], right: ['right', 'R', { m: 'droit', f: 'droite', pl: 'droits' }] };
const PAIRED = {
  clavicula: ['clavicle', 'Clavicule *', 'f', BONE, ['upper_limbs']],
  scapula: ['scapula', 'Scapula *', 'f', BONE, ['upper_limbs']],
  humerus: ['humerus', 'Humérus *', 'm', BONE, ['upper_limbs']],
  forearm_bones: ['forearm bones', 'Os de l’avant-bras *, radius et ulna non séparés', 'm', BONE, ['upper_limbs']],
  hand_bones: ['hand bones', 'Os de la main *, incomplets', 'f', BONE, ['upper_limbs']],
  foot_bones: ['foot bones', 'Os du pied *, en un bloc', 'm', BONE, []],
  autochthon: ['deep back muscles', 'Muscles profonds * du dos', 'pl', { layer: 1, cat: 1, weight: 'ct_organ' }, []],
  adrenal_gland: ['adrenal gland', 'Glande surrénale *', 'f', ORGAN, ['endocrine']],
  iliac_artery: ['iliac artery', 'Artère iliaque *', 'f', { layer: 3, cat: 5, weight: 'ct_organ' }, []],
  brachiocephalic_vein: ['brachiocephalic vein', 'Veine brachio-céphalique *', 'f', { layer: 4, cat: 6, weight: 'ct_organ' }, []],
};
const SINGLE = {
  skull: ['skull', 'Crâne et face, en un bloc', BONE, []],
  sternum: ['sternum', 'Sternum', BONE, ['thoracic_cage']],
  costal_cartilages: ['costal cartilages', 'Cartilages costaux', { ...BONE, cat: 3 }, ['thoracic_cage']],
  stomach: ['stomach', 'Estomac', ORGAN, ['VH_F_digestive_system']],
  esophagus: ['esophagus', 'Œsophage', ORGAN, ['VH_F_digestive_system']],
  thyroid_gland: ['thyroid gland', 'Glande thyroïde', ORGAN, ['endocrine']],
  common_carotid_artery_right: ['right common carotid artery', 'Artère carotide commune droite', { layer: 3, cat: 5, weight: 'ct_organ' }, []],
  subclavian_artery_right: ['right subclavian artery', 'Artère subclavière droite', { layer: 3, cat: 5, weight: 'ct_organ' }, []],
  atrial_appendage_left: ['left atrial appendage', 'Auricule gauche', { layer: 6, cat: 9, weight: 'ct_organ' }, ['VH_F_heart']],
};
const SYSTEM_OF = { 0: [], 1: [], 2: ['VH_F_skeletal_system'], 3: ['VH_F_circulatory_system'], 4: ['VH_F_circulatory_system'], 6: [] };

export function ctParts(ct) {
  const byName = new Map(ct.found.map(f => [f.name.replace(/^.*?__/, ''), f]));
  const out = [];
  const add = (source, en, fr, look, groups, stem, side, shared) => {
    const found = byName.get(source);
    if (!found) throw new Error(`Piece absente du modele reconstruit : ${source}`);
    const g = ct.geometry(found.node);
    fromCt(g.positions);
    out.push({ name: `CT_${source}`, en, fr, ...look, src: 'ct', group: 'ct', groups: [...groups, ...SYSTEM_OF[look.layer]], stem, side, shared, geometry: g });
  };
  for (const [key, [en, fr, agreement, look, groups]] of Object.entries(PAIRED)) {
    for (const [suffix, [word, letter, adjective]] of Object.entries(SIDES)) {
      add(`${key}_${suffix}`, `${word} ${en}`, fr.replace('*', adjective[agreement]), look, groups, key, letter, [en, fr.replace(' *', '')]);
    }
  }
  for (const [suffix, [word, letter, adjective]] of Object.entries(SIDES)) {
    for (let n = 1; n <= 12; n++) {
      add(`rib_${suffix}_${n}`, `${word} rib ${n}`, `Côte ${n} ${adjective.f}`, BONE, ['ribs', 'thoracic_cage'], `rib ${n}`, letter, [`rib ${n}`, `Côte ${n}`]);
    }
  }
  for (const [key, [en, fr, look, groups]] of Object.entries(SINGLE)) add(key, en, fr, look, groups, key, '');
  return out;
}

// ---- Muscles des membres inferieurs (Andreassen et al. 2023) : nom de la source -> nom du corps masculin.
const DONOR = {
  'Biceps femoris long': 'long head of * biceps femoris', 'Biceps femoris long head': 'long head of * biceps femoris',
  'Biceps femoris short': 'short head of * biceps femoris', 'Biceps femoris short head': 'short head of * biceps femoris',
  'Gastrocnemius lateral': 'lateral head of * gastrocnemius', 'Gastrocnemius medial': 'medial head of * gastrocnemius',
  'Inferior gemellus': '* gemellus inferior', 'Superior gemellus': '* gemellus superior',
  'Peroneus longus': '* fibularis longus', 'Tensor fasciae latae': '* tensor fasciae latae',
};
// Repere de human-atlas -> repere de l'atlas : translation relevee sur neuf structures communes (ecart nul).
const SHIFT = [-0.0061, -0.7926, 0.0068];
const male = JSON.parse(fs.readFileSync(new URL('../../assets/anatomy/body/atlas.json', import.meta.url), 'utf8'));
const FRENCH = new Map([...male.parts, ...male.groups].map(p => [p.en, p.fr]));

export function donorParts(dir) {
  const atlas = JSON.parse(fs.readFileSync(path.join(dir, 'atlas-female.json'), 'utf8'));
  const chunks = new Map();
  return atlas.parts.filter(p => p.system === 'donor-muscle').map(p => {
    const [, source, word] = p.name.match(/^(.*) \((left|right)\)$/);
    const template = DONOR[source] || `* ${source.toLowerCase()}`;
    const en = template.replace('*', word);
    const fr = FRENCH.get(en);
    if (!fr) throw new Error(`Muscle sans nom francais : ${en}`);
    if (!chunks.has(p.chunk)) chunks.set(p.chunk, fs.readFileSync(path.join(dir, `female-${p.chunk}.bin`)));
    const b = chunks.get(p.chunk);
    const copy = (at, bytes) => b.buffer.slice(b.byteOffset + at, b.byteOffset + at + bytes);
    const positions = new Float32Array(copy(p.positions, p.vertexCount * 12));
    const indices = new Uint32Array(copy(p.indices, p.indexCount * 4));
    // Des indices mal lus donnent des triangles qui traversent le muscle : la longueur des aretes le revele.
    const edges = Array.from({ length: indices.length / 3 }, (_, t) => {
      const [a, b] = [indices[t * 3] * 3, indices[t * 3 + 1] * 3];
      return Math.hypot(positions[a] - positions[b], positions[a + 1] - positions[b + 1], positions[a + 2] - positions[b + 2]);
    }).sort((x, y) => x - y);
    if (indices.some(i => i >= p.vertexCount) || !(edges[edges.length >> 1] < 0.02)) throw new Error(`Maillage illisible : ${p.name}`);
    for (let i = 0; i < positions.length; i++) positions[i] += SHIFT[i % 3];
    const side = word === 'left' ? 'L' : 'R';
    return { name: `AND_${source.replaceAll(' ', '_')}_${side}`, en, fr, layer: 1, cat: 1, weight: 'donor', src: 'and', group: 'and',
      groups: ['lower_muscles'], stem: template.replace('* ', ''), side,
      shared: [template.replace('* ', ''), fr.replace(/ (gauche|droite?)$/, '')], geometry: { positions, indices } };
  });
}

// ---- Raccord entre les sources : la peau modelee de l'atlas sert de reference, les autres pieces s'y placent.
// skin, tibias : geometries de l'atlas ; extra : pieces ajoutees ; breast : pieces du sein.
export function fitSkin({ skin, tibias, extra, breast }) {
  const probe = skinProbe(skin), of = name => extra.find(i => i.name === `CT_${name}`);
  for (const [side, word] of [['L', 'left'], ['R', 'right']]) {
    const names = { clavicle: 'clavicula', scapula: 'scapula', humerus: 'humerus', forearm: 'forearm_bones', hand: 'hand_bones', foot: 'foot_bones' };
    const items = Object.fromEntries(Object.entries(names).map(([k, n]) => [k, of(`${n}_${word}`)]));
    for (const item of Object.values(items)) { clean(item.geometry); item.src = 'pos'; }
    poseArm(side, Object.fromEntries(Object.entries(items).map(([k, i]) => [k, i.geometry])), skin, probe);
    poseFoot(side, items.foot.geometry, probe, tibias[side]);
  }
  // Parties molles qui affleurent : ramenees sous la peau. Les mamelons restent a la surface.
  const v = new THREE.Vector3();
  let moved = 0, worst = 0;
  for (const { geometry, name } of [...extra.filter(i => i.src === 'and'), ...breast.filter(i => !/nipple|areol/.test(i.name))]) {
    const p = geometry.positions, inset = /Rectus_femoris|Sartorius|Tensor|Gluteus_maximus/i.test(name) ? 0.0015 : 0.004;
    for (let i = 0; i < p.length; i += 3) {
      v.fromArray(p, i);
      if (probe.inside(v)) continue;
      const { point, distance } = probe.closest(v);
      point.clone().addScaledVector(point.clone().sub(v).normalize(), inset).toArray(p, i);
      moved++; worst = Math.max(worst, distance);
    }
  }
  console.log(`sous la peau : ${moved} sommets ramenes, au plus de ${(worst * 1000).toFixed(0)} mm`);
}
