// Les deux sources qui completent le corps feminin, ramenees dans le repere du Human Reference Atlas.
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const centre = positions => {
  const c = [0, 0, 0];
  for (let i = 0; i < positions.length; i++) c[i % 3] += positions[i] / (positions.length / 3);
  return c;
};

// Repere du scanner (Every Body) -> repere de l'atlas : demi-tour autour de la verticale puis translation.
// Releve sur 466 pieces communes ; l'ecart au tronc est verifie plus bas.
const fromCt = p => {
  for (let i = 0; i < p.length; i += 3) { p[i] = 0.004 - p[i]; p[i + 1] -= 0.869; p[i + 2] = -p[i + 2] - 0.074; }
  return p;
};

// Meilleure rotation et translation envoyant les points P sur les points Q (methode de Horn).
function rigid(P, Q) {
  const mean = a => a.reduce((s, p) => s.map((v, k) => v + p[k] / a.length), [0, 0, 0]);
  const cp = mean(P), cq = mean(Q), S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  P.forEach((p, k) => { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) S[i][j] += (p[i] - cp[i]) * (Q[k][j] - cq[j]); });
  const [[a, b, c], [d, e, f], [g, h, i]] = S;
  const N = [[a + e + i, f - h, g - c, b - d], [f - h, a - e - i, b + d, g + c], [g - c, b + d, -a + e - i, f + h], [b - d, g + c, f + h, -a - e + i]];
  const lift = N.flat().reduce((s, x) => s + Math.abs(x), 0);
  let v = [1, 0.01, 0.01, 0.01];
  for (let n = 0; n < 20000; n++) {
    const next = N.map((row, k) => row.reduce((s, x, m) => s + x * v[m], lift * v[k]));
    const length = Math.hypot(...next);
    v = next.map(x => x / length);
  }
  const [w, x, y, z] = v;
  const R = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]];
  const turn = p => R.map(r => r[0] * p[0] + r[1] * p[1] + r[2] * p[2]);
  const t = cq.map((c, k) => c - turn(cp)[k]);
  const move = p => turn(p).map((c, k) => c + t[k]);
  return { move, worst: Math.max(...P.map((p, k) => Math.hypot(...move(p).map((c, m) => c - Q[k][m])))) };
}

// Pour chaque jambe, le deplacement qui amene les os de l'atlas sur la pose du scanner.
export function legFit(hra, ct) {
  const mine = new Map(hra.found.map(f => [f.name.toLowerCase().replace(/^vh_f_/, ''), f]));
  const shared = ct.found.filter(f => /__hra_/.test(f.name))
    .map(f => ({ key: f.name.toLowerCase().replace(/^.*__hra_/, ''), node: f.node })).filter(f => mine.has(f.key));
  const out = {};
  for (const side of ['L', 'R']) {
    const s = side.toLowerCase();
    const leg = shared.filter(f => /femur|tibia|fibula|patella|condyle|menisc|cruciate|fossa|trochlear/.test(f.key) && new RegExp(`_${s}(_|$)`).test(f.key));
    const P = leg.map(f => centre(hra.geometry(mine.get(f.key).node).positions));
    const Q = leg.map(f => centre(fromCt(ct.geometry(f.node).positions)));
    const fit = rigid(P, Q);
    if (leg.length < 6 || fit.worst > 0.012) throw new Error(`Jambe ${side} : recalage douteux (${leg.length} pieces, ecart ${fit.worst})`);
    console.log(`jambe ${side} : ${leg.length} pieces, ecart maximal ${(fit.worst * 1000).toFixed(1)} mm`);
    out[side] = positions => {
      for (let i = 0; i < positions.length; i += 3) positions.set(fit.move([positions[i], positions[i + 1], positions[i + 2]]), i);
      return positions;
    };
  }
  return out;
}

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
  skin: ['skin', 'Peau', { layer: 0, cat: 0, weight: 'ct_skin' }, []],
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
// Muscles de la hanche : ils tiennent au bassin, que la pose des jambes ne deplace pas.
const HIP = /Gluteus|Iliacus|Psoas|Piriformis|gemellus|Obturator|Quadratus|\bTensor/i;
// Repere de human-atlas -> repere de l'atlas : translation relevee sur neuf structures communes (ecart nul).
const SHIFT = [-0.0061, -0.7926, 0.0068];
const male = JSON.parse(fs.readFileSync(new URL('../../assets/anatomy/body/atlas.json', import.meta.url), 'utf8'));
const FRENCH = new Map([...male.parts, ...male.groups].map(p => [p.en, p.fr]));

export function donorParts(dir, legs) {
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
    if (!HIP.test(source)) legs[side](positions);
    return { name: `AND_${source.replaceAll(' ', '_')}_${side}`, en, fr, layer: 1, cat: 1, weight: 'donor', src: 'and', group: 'and',
      groups: ['lower_muscles'], stem: template.replace('* ', ''), side,
      shared: [template.replace('* ', ''), fr.replace(/ (gauche|droite?)$/, '')], geometry: { positions, indices } };
  });
}

// ---- Raccord entre les sources : la peau vient d'un scanner d'un corps couche, l'atlas a ete modele autrement.
function skinTest(skin) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(skin.positions, 3));
  g.setIndex(new THREE.BufferAttribute(skin.indices.slice(), 1));
  const bvh = new MeshBVH(g);
  // La surface du scanner n'est pas parfaitement close : trois rayons votent.
  const dirs = [[1, 0.013, 0.007], [-0.011, 0.009, 1], [0.008, -0.012, -1]].map(d => new THREE.Vector3(...d).normalize());
  const ray = new THREE.Ray();
  return {
    inside: v => dirs.filter(d => { ray.origin.copy(v); ray.direction.copy(d); return bvh.raycast(ray, THREE.DoubleSide).length % 2 === 1; }).length >= 2,
    closest: v => bvh.closestPointToPoint(v),
    // Profondeur de la peau vers l'avant au point (x, y).
    front: (x, y) => {
      ray.origin.set(x, y, -0.01); ray.direction.set(0, 0, 1);
      return Math.max(...bvh.raycast(ray, THREE.DoubleSide).map(h => h.point.z));
    },
  };
}

// Les seins de l'atlas depassent de 5 cm la peau du scanner (sujet couche) : on les aplatit vers le thorax.
function flattenBreasts(items, test) {
  const BACK = 0.05; // devant des cotes, en metres (repere final)
  const out = [];
  for (const side of ['L', 'R']) {
    const parts = items.filter(i => i.group === 'VH_F_mammary_gland' && i.name.endsWith(`_${side}`));
    const nipple = parts.find(i => i.name === `VH_F_nipple_${side}`);
    if (!nipple) throw new Error(`Mamelon ${side} introuvable`);
    const c = centre(nipple.geometry.positions);
    let tip = -Infinity;
    for (let i = 2; i < nipple.geometry.positions.length; i += 3) tip = Math.max(tip, nipple.geometry.positions[i]);
    const scale = (test.front(c[0], c[1]) - 0.001 - BACK) / (tip - BACK);
    if (!(scale > 0.3 && scale <= 1.05)) throw new Error(`Aplatissement du sein ${side} invraisemblable : ${scale}`);
    console.log(`sein ${side} : epaisseur x ${scale.toFixed(2)}`);
    for (const item of parts) {
      const p = item.geometry.positions;
      for (let i = 2; i < p.length; i += 3) if (p[i] > BACK) p[i] = BACK + (p[i] - BACK) * scale;
      item.src = 'fit';
      out.push(item);
    }
  }
  return out;
}

// Ramene sous la peau (quelques millimetres) les sommets des parties molles qui la traversent.
function tuck(items, test) {
  const v = new THREE.Vector3();
  let moved = 0, worst = 0;
  for (const { geometry, side, name } of items) {
    const p = geometry.positions, sign = { L: 1, R: -1 }[side];
    // Les muscles superficiels restent au-dessus de leurs voisins : sans cet ecart, ils se confondent.
    const inset = /Rectus_femoris|Sartorius|Tensor|Gluteus_maximus/i.test(name) ? 0.0015 : 0.004;
    // Les jambes du scanner se touchent : un muscle ne doit pas passer dans l'autre.
    if (sign) for (let i = 0; i < p.length; i += 3) if (p[i + 1] < 0.75 && sign * p[i] < 0.001) p[i] = sign * 0.001;
    for (let i = 0; i < p.length; i += 3) {
      v.fromArray(p, i);
      if (test.inside(v)) continue;
      const hit = test.closest(v);
      const depth = hit.distance;
      const target = hit.point.addScaledVector(hit.point.clone().sub(v).normalize(), inset);
      // Les jambes se touchent : la peau la plus proche peut etre celle de l'autre jambe.
      if (sign && sign * v.x > 0 && sign * target.x < 0) continue;
      target.toArray(p, i);
      moved++; worst = Math.max(worst, depth);
    }
  }
  console.log(`sous la peau : ${moved} sommets ramenes, au plus de ${(worst * 1000).toFixed(0)} mm`);
}

const SOFT = /mammary|muscles_of_knee|tendon|ligament|patellar|rectus_femoris/i;
export function fitSkin(items, extra) {
  const test = skinTest(extra.find(i => i.name === 'CT_skin').geometry);
  const breasts = flattenBreasts(items, test);
  const soft = [...items.filter(i => i.group !== 'VH_F_mammary_gland' && SOFT.test(i.name) && !/lens|ovary|uter/i.test(i.name)), ...extra.filter(i => i.src === 'and')];
  tuck([...breasts, ...soft], test);
}
