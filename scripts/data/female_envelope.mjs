// Enveloppe corporelle feminine : le corps modele de MakeHuman (CC0 1.0, github.com/makehumancommunity/mpfb2), regle par sa
// morphologie globale et par les longueurs du squelette. AUCUN gonflement local : la silhouette ne suit pas chaque piece.
// C'est une silhouette DESSINEE, pas un releve anatomique ; les ecarts avec l'interieur sont mesures par audit_female.mjs.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { topology } from './audit_female.mjs';

const V = (...a) => new THREE.Vector3(...a);
const mean = list => list.reduce((s, p) => s.add(p), V()).divideScalar(list.length);

// Directions reparties sur la sphere.
const WAYS = Array.from({ length: 26 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 26, r = Math.sqrt(1 - y * y), a = i * 2.39996; return V(Math.cos(a) * r, y, Math.sin(a) * r); });

// Morphologie : cibles MakeHuman et leur dosage.
const M = 'macrodetails/', MORPH = {
  [`${M}caucasian-female-young`]: 0.4, [`${M}african-female-young`]: 0.3, [`${M}asian-female-young`]: 0.3,
  [`${M}universal-female-young-averagemuscle-averageweight`]: 1,
  [`${M}proportions/female-young-averagemuscle-averageweight-idealproportions`]: 0.75,
};
const deltas = (dir, name) => zlib.gunzipSync(fs.readFileSync(path.join(dir, `targets/${name}.target.gz`))).toString().split('\n')
  .map(l => l.trim().split(/\s+/)).filter(a => a.length === 4 && !a[0].startsWith('#')).map(a => a.map(Number));

function load(dir, extra = {}) {
  const v = [], faces = {}, groups = {};
  let g = '';
  for (const line of fs.readFileSync(path.join(dir, '3dobjs/base.obj'), 'utf8').split('\n')) {
    const a = line.trim().split(/\s+/);
    if (a[0] === 'v') v.push(V(+a[1], +a[2], +a[3]));
    else if (a[0] === 'g') g = a[1];
    else if (a[0] === 'f') { const f = a.slice(1).map(x => parseInt(x, 10) - 1); (faces[g] ||= []).push(f); (groups[g] ||= new Set()); f.forEach(i => groups[g].add(i)); }
  }
  for (const [name, w] of Object.entries({ ...MORPH, ...extra })) {
    for (const [i, x, y, z] of deltas(dir, name)) { v[i].x += w * x; v[i].y += w * y; v[i].z += w * z; }
  }
  const { bones = null, ...rest } = JSON.parse(fs.readFileSync(path.join(dir, 'rigs/standard/rig.default.json'), 'utf8'));
  const weights = JSON.parse(fs.readFileSync(path.join(dir, 'rigs/standard/weights.default.json'), 'utf8')).weights;
  return { v, faces, joint: n => mean([...groups[`joint-${n}`]].map(i => v[i].clone())), bones: bones || rest, weights };
}

const lerpKnots = (knots, y) => {
  let i = 0;
  while (i < knots.length - 2 && y > knots[i + 1][0]) i++;
  const [a, b] = [knots[i], knots[i + 1]], t = (y - a[0]) / (b[0] - a[0]);
  return a[1].map((x, k) => x + (b[1][k] - x) * t);
};

// Repere d'un os : axe et direction de reference.
const basis = (along, ref) => { const y = along.clone().normalize(), z = ref.clone().addScaledVector(y, -ref.dot(y)).normalize(); return new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z); };
// Segment [a, b] amene sur [c, d] : longueur etiree, epaisseur a l'echelle `wide`.
function segment(a, b, refA, c, d, refC, wide) {
  const long = c.distanceTo(d) / a.distanceTo(b), from = basis(b.clone().sub(a), refA), to = basis(d.clone().sub(c), refC);
  return new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).multiply(to).multiply(new THREE.Matrix4().makeScale(wide, long, wide)).multiply(from.invert()).multiply(new THREE.Matrix4().makeTranslation(-a.x, -a.y, -a.z));
}

// Les deux cotes du squelette different un peu : la silhouette prend leur moyenne, elle est donc symetrique.
function even(t) {
  const flip = p => V(-p.x, p.y, p.z);
  for (const k of ['hip', 'knee', 'ankle', 'toe', 'shoulder', 'elbow', 'wrist']) { const m = t[k].L.clone().add(flip(t[k].R)).multiplyScalar(0.5); t[k] = { L: m, R: flip(m) }; }
  t.eye.x = Math.abs(t.eye.x);
  return t;
}

// target : reperes mesures sur le squelette (voir landmarks). shape : epaisseurs globales, en fraction de l'echelle du corps.
function envelope(dir, target, { morph, stance, depth = 1, thigh = 1, calf = 1, arm: armWide = 1, hand = 1, head: headScale } = {}) {
  const mh = load(dir, morph), { joint } = mh, rule = {};
  const size = (target.shoulder.L.y - target.ankle.L.y) / (joint('l-shoulder').y - joint('l-ankle').y);
  const hip = joint('l-upper-leg'), sh = joint('l-shoulder'), eye = joint('l-eye');
  const top = Math.max(...mh.faces.body.flat().map(i => mh.v[i].y));
  // Tronc : une seule rampe des hanches aux epaules.
  const knots = [[hip.y, [target.hip.L.y, target.hip.L.x / hip.x, target.hip.L.z - hip.z * size]], [sh.y, [target.shoulder.L.y, target.shoulder.L.x / sh.x, target.shoulder.L.z - sh.z * size]]];
  const hs = headScale || ((target.top + 0.008 - target.eye.y) / (top - eye.y) + target.eye.x / eye.x) / 2;
  console.log('enveloppe : echelle', size.toFixed(4), 'largeur hanches', (knots[0][1][1] / size).toFixed(3), 'epaules', (knots[1][1][1] / size).toFixed(3), 'hauteur du tronc', ((knots[1][1][0] - knots[0][1][0]) / (sh.y - hip.y) / size).toFixed(3), 'tete', (hs / size).toFixed(3));

  const headAt = p => V(p.x * hs, target.eye.y + (p.y - eye.y) * hs, target.eye.z + (p.z - eye.z) * hs), chin = joint('head').y;
  // Posture : la courbure du dos suit celle de la colonne du sujet, lissee sur une vingtaine de centimetres. Dos et ventre avancent ensemble.
  const lean = stance || (() => 0), full = y => step(target.hip.L.y - 0.12, target.hip.L.y + 0.08, y) * (1 - step(target.shoulder.L.y - 0.06, target.shoulder.L.y + 0.1, y));
  const trunk = p => { const [y, sx, z] = lerpKnots(knots, Math.min(p.y, sh.y)), extra = Math.max(0, p.y - sh.y), at = y + extra * size; return V(p.x * sx, at, z + p.z * size + p.z * size * (depth - 1) * full(at) + lean(at)); };
  const joined = p => { const t = Math.min(1, Math.max(0, (p.y - sh.y - 0.05) / (chin - sh.y))), s = t * t * (3 - 2 * t); return trunk(p).lerp(headAt(p), s); };
  // Le cou suit les cervicales : le milieu de la cinquieme est un peu en arriere du milieu du cou.
  const ring = mh.faces.body.flat().map(i => mh.v[i]).filter(p => Math.abs(p.x) < 0.75 && p.y > sh.y && p.y < eye.y).map(joined).filter(p => Math.abs(p.y - target.neck.y) < 0.008);
  const nape = ring.length ? target.neck.z + 0.016 - (Math.min(...ring.map(p => p.z)) + Math.max(...ring.map(p => p.z))) / 2 : 0;
  const body = p => { const q = joined(p); q.z += nape * Math.exp(-(((q.y - target.neck.y) / 0.055) ** 2)); return q; };
  for (const [S, s] of [['L', 'l'], ['R', 'r']]) {
    const j = n => joint(`${s}-${n}`), T = n => target[n][S], front = V(0, 0, 1), sign = S === 'L' ? 1 : -1;
    const set = (names, m) => names.forEach(n => { rule[`${n}.${S}`] = m; });
    set(['upperleg01', 'upperleg02'], segment(j('upper-leg'), j('knee'), front, T('hip'), T('knee'), front, size * thigh));
    set(['lowerleg01', 'lowerleg02'], segment(j('knee'), j('ankle'), front, T('knee'), T('ankle'), front, size * calf));
    const feet = Object.keys(mh.bones).filter(n => n.endsWith(`.${S}`) && /^(foot|toe)/.test(n)).map(n => n.slice(0, -2));
    // Pied a plat : meme pente que dans le modele, seulement tourne et mis a la longueur du squelette.
    const own = j('toe-2-4').sub(j('ankle')), goal = T('toe').clone().sub(T('ankle')), k = Math.hypot(goal.x, goal.z) / Math.hypot(own.x, own.z);
    goal.multiplyScalar(1.035); // les orteils depassent un peu le bout des os
    set(feet, segment(j('ankle'), j('toe-2-4'), V(0, 1, 0), T('ankle'), T('ankle').clone().add(V(goal.x, own.y * k, goal.z)), V(0, 1, 0), size));
    set(['upperarm01', 'upperarm02'], segment(j('shoulder'), j('elbow'), front, T('shoulder'), T('elbow'), front, size * armWide));
    // L'avant-bras tourne progressivement, la main reste celle du modele : doigts naturels, paume vers l'avant et un peu en dedans.
    const a = j('elbow'), b = j('hand'), c = T('elbow'), d = T('wrist'), axis = d.clone().sub(c).normalize();
    const palmA = j('finger-2-1').sub(b).cross(j('finger-5-1').sub(b)).multiplyScalar(sign).normalize(), palmC = V(-0.45 * sign, 0, 1).normalize();
    const plain = palmA.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(b.clone().sub(a).normalize(), axis)), flat = v => v.clone().addScaledVector(axis, -v.dot(axis)).normalize();
    const twist = Math.atan2(flat(plain).cross(flat(palmC)).dot(axis), flat(plain).dot(flat(palmC))), turn = k => plain.clone().applyAxisAngle(axis, twist * k);
    set(['lowerarm01'], segment(a, b, palmA, c, d, turn(0.35), size * armWide)); set(['lowerarm02'], segment(a, b, palmA, c, d, turn(0.75), size * armWide));
    const along = j('finger-3-1').sub(b).normalize(), end = b.clone().add(along), to = d.clone().addScaledVector(axis, size * hand);
    const whole = segment(b, end, palmA, d, to, turn(1), size * hand);
    set(['wrist', 'metacarpal1', 'metacarpal2', 'metacarpal3', 'metacarpal4', ...[1, 2, 3, 4, 5].flatMap(f => [1, 2, 3].map(k => `finger${f}-${k}`))], whole);
    if (S === 'L') console.log(`  avant-bras : longueur ${(c.distanceTo(d) / a.distanceTo(b) / size).toFixed(3)}, bras ${(T('shoulder').distanceTo(c) / j('shoulder').distanceTo(a) / size).toFixed(3)}, cuisse ${(T('hip').distanceTo(T('knee')) / j('upper-leg').distanceTo(j('knee')) / size).toFixed(3)}, jambe ${(T('knee').distanceTo(T('ankle')) / j('knee').distanceTo(j('ankle')) / size).toFixed(3)}, torsion ${(twist * 57.3).toFixed(0)}°`);
  }
  const out = mh.v.map(() => V()), sum = new Float32Array(mh.v.length), arm = new Float32Array(mh.v.length);
  for (const [bone, list] of Object.entries(mh.weights)) {
    const m = rule[bone], limb = /^(upperarm|lowerarm|wrist|metacarpal|finger)/.test(bone);
    for (const [i, w] of list) { out[i].addScaledVector(m ? mh.v[i].clone().applyMatrix4(m) : body(mh.v[i]), w); sum[i] += w; if (limb) arm[i] += w; }
  }
  out.forEach((p, i) => (sum[i] ? p.divideScalar(sum[i]) : p.copy(body(mh.v[i]))));
  // Yeux et cils du modele : portes par la tete, d'un bloc.
  for (const [g, list] of Object.entries(mh.faces)) if (/eye/.test(g)) for (const i of new Set(list.flat())) out[i].copy(headAt(mh.v[i]));
  return { points: out, faces: mh.faces, arm, size, hs, plain: mh };
}

// Sous-division de Catmull-Clark : surface lisse a partir des quadrilateres.
function subdivide(points, faces) {
  const edges = new Map(), key = (a, b) => (a < b ? a * 1e6 + b : b * 1e6 + a), out = points.map(() => null), centre = faces.map(f => mean(f.map(i => points[i].clone())));
  const around = points.map(() => ({ f: V(), nf: 0, e: V(), ne: 0, border: [] }));
  faces.forEach((f, n) => f.forEach((a, k) => {
    const b = f[(k + 1) % f.length], id = key(a, b);
    if (!edges.has(id)) edges.set(id, { a, b, faces: [] });
    edges.get(id).faces.push(n);
    around[a].f.add(centre[n]); around[a].nf++;
  }));
  for (const e of edges.values()) {
    const m = points[e.a].clone().add(points[e.b]).multiplyScalar(0.5);
    e.at = e.faces.length === 2 ? m.clone().multiplyScalar(2).add(centre[e.faces[0]]).add(centre[e.faces[1]]).multiplyScalar(0.25) : m;
    for (const v of [e.a, e.b]) { around[v].e.add(m); around[v].ne++; if (e.faces.length !== 2) around[v].border.push(m); }
  }
  points.forEach((p, i) => {
    const { f, nf, e, ne, border } = around[i];
    out[i] = !nf ? p.clone() : border.length ? p.clone().multiplyScalar(0.75).addScaledVector(border.reduce((s, m) => s.add(m), V()).divideScalar(border.length), 0.25)
      : f.divideScalar(nf).add(e.divideScalar(ne).multiplyScalar(2)).add(p.clone().multiplyScalar(nf - 3)).divideScalar(nf);
  });
  const quads = [];
  for (const e of edges.values()) e.id = out.push(e.at) - 1;
  faces.forEach((f, n) => {
    const c = out.push(centre[n]) - 1, l = f.length;
    f.forEach((a, k) => quads.push([a, edges.get(key(a, f[(k + 1) % l])).id, c, edges.get(key(f[(k + l - 1) % l], a)).id]));
  });
  return { points: out, faces: quads };
}

// Garde les seuls points utilises, en triangles.
function triangles(points, faces) {
  const id = new Map(), place = [], tri = [];
  const use = i => { if (!id.has(i)) { id.set(i, place.length / 3); place.push(points[i].x, points[i].y, points[i].z); } return id.get(i); };
  for (const [a, b, c, d] of faces) { tri.push(use(a), use(b), use(c)); if (d !== undefined && d !== a) tri.push(use(a), use(c), use(d)); }
  return { positions: new Float32Array(place), indices: new Uint32Array(tri) };
}

// Aisselle : le bras abaisse y plisse le modele. La jonction, et elle seule, est detendue.
function easeArmpit({ points, faces, arm }, passes = 40) {
  const near = points.map(() => new Set());
  faces.body.forEach(f => f.forEach((a, k) => { const b = f[(k + 1) % f.length]; near[a].add(b); near[b].add(a); }));
  let weight = arm.map((a, i) => (near[i].size ? Math.min(1, 4.5 * a * (1 - a)) : 0));
  for (let k = 0; k < 3; k++) weight = weight.map((w, i) => (near[i].size ? Math.max(w, 0.8 * [...near[i]].reduce((s, j) => s + weight[j], 0) / near[i].size) : 0));
  for (let k = 0; k < passes; k++) {
    const next = points.map((p, i) => (weight[i] < 0.02 ? null : p.clone().lerp(mean([...near[i]].map(j => points[j])), 0.6 * weight[i])));
    next.forEach((p, i) => { if (p) points[i].copy(p); });
  }
}

// Plis des doigts, des orteils et de l'aine : les faces qui se croisent encore sont detendues avec leurs voisines.
function untangle(points, faces, where, rounds = 30) {
  const near = points.map(() => new Set()), key = p => `${p.x.toFixed(6)},${p.y.toFixed(6)},${p.z.toFixed(6)}`;
  faces.forEach(f => f.forEach((a, k) => { const b = f[(k + 1) % f.length]; near[a].add(b); near[b].add(a); }));
  let count = 0, first = 0, worst = 0;
  const start = points.map(p => p.clone());
  for (let round = 0; round < rounds; round++) {
    const { positions: p, indices: index } = triangles(points, faces), hit = new Set(topology({ p, index }, true).corners.filter(where).map(key));
    count = hit.size; if (!round) first = count;
    if (!count) break;
    const all = new Set(points.flatMap((q, i) => (near[i].size && hit.has(key(V(Math.fround(q.x), Math.fround(q.y), Math.fround(q.z)))) ? [i] : [])));
    for (const i of [...all]) near[i].forEach(j => all.add(j));
    for (let pass = 0; pass < 2; pass++) [...all].map(i => [i, points[i].clone().lerp(mean([...near[i]].map(j => points[j])), 0.45)]).forEach(([i, q]) => points[i].copy(q));
  }
  points.forEach((p, i) => { worst = Math.max(worst, p.distanceTo(start[i])); });
  console.log(`  plis demeles : ${first} -> ${count} sommets en cause, deplacement ${(worst * 1000).toFixed(1)} mm au plus`);
}

// Un point est dans l'enveloppe si aucun rayon ne s'en echappe : juste meme dans un pli ou la normale trompe.
export { triangles };
export function insideTest({ positions, indices }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions.slice(), 3)); g.setIndex(new THREE.BufferAttribute(indices.slice(), 1));
  const bvh = new MeshBVH(g), ray = new THREE.Ray();
  return { inside: p => WAYS.every(d => { ray.origin.copy(p); ray.direction.copy(d); return bvh.raycastFirst(ray, THREE.DoubleSide); }), distance: p => bvh.closestPointToPoint(p).distance };
}

// Retire ce qu'on ne voit jamais du dehors : cavite de la bouche, fond des orbites.
function outerFaces(points, faces) {
  const g = new THREE.BufferGeometry(), flat = new Float32Array(points.length * 3), index = [];
  points.forEach((p, i) => p.toArray(flat, i * 3));
  faces.forEach(f => { index.push(f[0], f[1], f[2]); if (f.length > 3) index.push(f[0], f[2], f[3]); });
  g.setAttribute('position', new THREE.BufferAttribute(flat, 3)); g.setIndex(index);
  const bvh = new MeshBVH(g), ray = new THREE.Ray(), rays = Array.from({ length: 160 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 160, r = Math.sqrt(1 - y * y), a = i * 2.39996; return V(Math.cos(a) * r, y, Math.sin(a) * r); });
  const hidden = faces.map(f => {
    const c = mean(f.map(i => points[i].clone())), n = points[f[1]].clone().sub(points[f[0]]).cross(points[f[2]].clone().sub(points[f[0]])).normalize();
    ray.origin.copy(c).addScaledVector(n, 0.0015);
    return !rays.some(d => { if (d.dot(n) < 0.05) return false; ray.direction.copy(d); return !bvh.raycastFirst(ray, THREE.DoubleSide); });
  });
  // Seules les poches d'un seul tenant sont retirees : une face isolee au creux d'un pli reste.
  const by = points.map(() => []), seen = new Uint8Array(faces.length), drop = new Uint8Array(faces.length);
  faces.forEach((f, n) => f.forEach(i => by[i].push(n)));
  faces.forEach((_, s) => {
    if (!hidden[s] || seen[s]) return;
    const pocket = [s]; seen[s] = 1;
    for (let k = 0; k < pocket.length; k++) for (const i of faces[pocket[k]]) for (const n of by[i]) if (hidden[n] && !seen[n]) { seen[n] = 1; pocket.push(n); }
    if (pocket.length > 40) pocket.forEach(n => { drop[n] = 1; });
  });
  // Le bord d'une poche est garde sur trois rangs : la decoupe ne se voit pas.
  for (let ring = 0; ring < 3; ring++) {
    const keep = [];
    faces.forEach((f, n) => { if (drop[n] && f.some(i => by[i].some(m => !drop[m]))) keep.push(n); });
    keep.forEach(n => { drop[n] = 0; });
  }
  return faces.filter((_, n) => !drop[n]);
}

// ---- Assemblage. parts : [{ name, group, geometry }] deja en place, jamais modifiees ; pose : reperes des bras.
const cloud = ({ positions: p }) => Array.from({ length: p.length / 3 }, (_, i) => V(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]));
const box = list => new THREE.Box3().setFromPoints(list);

function landmarks(points, pose) {
  const t = { hip: {}, knee: {}, ankle: {}, toe: {}, shoulder: {}, elbow: {}, wrist: {}, fingers: {} };
  for (const S of ['L', 'R']) {
    const g = S === 'L' ? 1 : -1, femur = points(`VH_F_femur_${S}`), tibia = points(`VH_F_tibia_${S}`), foot = points(`CT_foot_bones_${S === 'L' ? 'left' : 'right'}`);
    const inner = femur.reduce((a, b) => (b.y > -0.03 && g * b.x < g * a.x ? b : a), V(g * 9, 0, 0)), low = l => Math.min(...l.map(p => p.y));
    t.hip[S] = box(femur.filter(p => p.distanceTo(inner) < 0.03)).getCenter(V());
    const knee = low(femur), ankle = low(tibia), tip = Math.max(...foot.map(p => p.z));
    t.knee[S] = mean(femur.filter(p => p.y < knee + 0.03));
    // Milieu des deux malleoles : tibia ET fibula.
    t.ankle[S] = box([...tibia, ...points(`VH_F_fibula_${S}`)].filter(p => p.y < ankle + 0.02)).getCenter(V());
    t.toe[S] = mean(foot.filter(p => p.z > tip - 0.012));
    for (const k of ['shoulder', 'elbow', 'wrist', 'fingers']) t[k][S] = pose[S][k];
  }
  const eyes = ['L', 'R'].map(S => box(points(`VH_F_sclera_${S}`)).getCenter(V()));
  t.eye = V((eyes[0].x - eyes[1].x) / 2, (eyes[0].y + eyes[1].y) / 2, (eyes[0].z + eyes[1].z) / 2);
  t.neck = box(points('VH_F_cervical_vertebra_5')).getCenter(V());
  t.top = Math.max(...points('CT_skull').map(p => p.y));
  return { t, eyes };
}

// ---- Cheveux courts, sourcils et cils : dessines ici a partir de la peau (aucune source tierce), en deux pieces.
const noise = (() => { const h = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }; return (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; }; })();
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Garde le plus grand morceau d'un seul tenant (le fond des orbites, au-dessus des yeux, n'est pas du cuir chevelu).
function largest(faces) {
  const root = new Map(), find = i => { let r = i; while ((root.get(r) ?? r) !== r) r = root.get(r); root.set(i, r); return r; };
  for (const f of faces) for (const i of f) root.set(find(i), find(f[0]));
  const count = new Map();
  for (const f of faces) count.set(find(f[0]), (count.get(find(f[0])) || 0) + 1);
  const best = [...count].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  return faces.filter(f => find(f[0]) === best);
}
function hairOf(dir, model, eye) {
  const { points, faces } = model, head = faces.body.filter(f => f.every(i => points[i].y > eye.y - 0.12)), a = subdivide(points, head), b = subdivide(a.points, a.faces), c = subdivide(b.points, b.faces);
  const list = c.points;
  // Pavillon : ce qui depasse nettement du crane quand la cible « wing » l'ecarte.
  const lobes = ['l', 'r'].flatMap(s => { const l = deltas(dir, `ears/${s}-ear-wing-incr`).map(([i, x, y, z]) => [i, Math.hypot(x, y, z)]), top = Math.max(...l.map(a => a[1])); return l.filter(a => a[1] > top * 0.3).map(([i]) => points[i]); }), earBox = [1, -1].map(s => new THREE.Box3().setFromPoints(lobes.filter(p => s * p.x > 0)));
  const normal = list.map(() => V()), A = V(), B = V(), used = new Set();
  for (const f of c.faces) { const n = A.copy(list[f[2]]).sub(list[f[0]]).clone().cross(B.copy(list[f[3]]).sub(list[f[1]])); for (const i of f) { normal[i].add(n); used.add(i); } }
  normal.forEach(n => n.normalize());
  const skull = new THREE.Box3().setFromPoints([...used].map(i => list[i]).filter(p => p.y > eye.y)), mid = skull.getCenter(V()), crown = (console.log('  oreille (mm sous/sur les yeux, avant)', [earBox[0].min.y - eye.y, earBox[0].max.y - eye.y, earBox[0].min.z - mid.z, earBox[0].max.z - mid.z].map(x => (x * 1000).toFixed(0)).join(' ')), V)(0.012, skull.max.y, mid.z - 0.035);
  // Lisiere : front, tempes, contour de l'oreille, nuque.
  const inEar = p => { const e = earBox[p.x > 0 ? 0 : 1]; return p.y > e.min.y - 0.003 && p.y < e.max.y + 0.002 && p.z > e.min.z - 0.001 && p.z < e.max.z + 0.002 ? 1 : 0; };
  const line = p => { const f = (p.z - mid.z) / (skull.max.z - mid.z), forehead = eye.y + 0.062 - 0.010 * step(0.02, 0.055, Math.abs(p.x)), temple = eye.y + 0.004, nape = eye.y - 0.062;
    return f > 0.55 ? temple + (forehead - temple) * step(0.55, 0.86, f) : f > 0.05 ? eye.y - 0.012 + 0.016 * step(0.05, 0.55, f) : nape + (eye.y - 0.012 - nape) * step(-0.35, 0.05, f); };
  const depth = p => { const over = p.y - line(p); return inEar(p) || over < 0 ? 0 : step(0, 0.022, over) * (0.006 + 0.010 * step(eye.y, skull.max.y - 0.02, p.y)); };
  const strand = p => { const r = Math.hypot(p.x - crown.x, p.z - crown.z), a = Math.atan2(p.x - crown.x, p.z - crown.z) + r * 5; return (noise(a * 26 + 40, r * 16) - 0.5) * 0.7 + (noise(a * 62 + 90, r * 22) - 0.5) * 0.4; };
  // Sourcils : a l'endroit que les cibles « eyebrows » deplacent.
  const ridge = deltas(dir, 'eyebrows/eyebrows-trans-up').map(([i, x, y, z]) => [points[i], Math.hypot(x, y, z)]), most = Math.max(...ridge.map(r => r[1]));
  const near = ridge.filter(r => r[1] > most * 0.6).map(r => r[0]), level = near.reduce((s, p) => s + p.y, 0) / near.length;
  const browAt = p => { const u = (Math.abs(p.x) - 0.013) / 0.040; if (u < 0 || u > 1 || p.z < mid.z) return 0; const y = level - 0.002 + 0.0085 * Math.sin(Math.min(1, u * 1.25) * 1.75) - 0.006 * u * u; return (1 - Math.min(1, Math.abs(p.y - y) / (0.0036 * (1 - 0.72 * u * u)))) * step(0, 0.12, u); };
  const out = [], hairs = new Map(), hairs2 = new Map(), made = [], brows = [];
  const put = (i, lift, where) => { if (!where.has(i)) where.set(i, out.push(list[i].clone().addScaledVector(normal[i], lift)) - 1); return where.get(i); };
  const h = list.map((p, i) => (used.has(i) ? depth(p) : 0)), w = list.map((p, i) => (used.has(i) ? browAt(p) : 0));
  for (const f of c.faces) {
    if (f.some(i => h[i] > 0)) made.push(f.map(i => put(i, h[i] > 0 ? h[i] * (1 + 0.42 * strand(list[i])) + 0.0004 : -0.0006, hairs)));
    else if (f.some(i => w[i] > 0)) brows.push(f.map(i => put(i, w[i] > 0 ? 0.0003 + 0.0011 * Math.sqrt(w[i]) * (0.75 + 0.5 * noise(Math.abs(list[i].x) * 1500 + list[i].y * 900, list[i].y * 260)) : -0.0004, hairs2)));
  }
  for (const [g, l] of Object.entries(faces)) if (/eyelashes/.test(g)) for (const f of l) { brows.push(f.map(i => out.push(points[i].clone()) - 1)); }
  return { hair: triangles(out, largest(made)), brows: triangles(out, brows) };
}

// Reperes de couleur portes par la peau : areoles et levres. [x, y, z, rayon x, rayon y, rayon z, teinte]
function marksOf(dir, { points }) {
  const tips = [1, -1].map(s => { const [i] = deltas(dir, `breast/nipple-point-incr`).filter(([i]) => s * points[i].x > 0).map(([i, x, y, z]) => [i, Math.hypot(x, y, z)]).sort((a, b) => b[1] - a[1])[0]; return points[i]; });
  const lips = new THREE.Box3().setFromPoints(['mouth/mouth-lowerlip-volume-incr', 'mouth/mouth-upperlip-volume-incr'].flatMap(n => { const l = deltas(dir, n).map(([i, x, y, z]) => [i, Math.hypot(x, y, z)]), top = Math.max(...l.map(a => a[1])); return l.filter(a => a[1] > top * 0.35).map(([i]) => points[i]); })), c = lips.getCenter(V()), s = lips.getSize(V());
  return [...tips.map(p => [p.x, p.y, p.z, 0.017, 0.017, 0.02, 0]), [c.x, c.y, lips.max.z - 0.006, s.x * 0.52, s.y * 0.5, 0.022, 1]];
}

// Yeux dessines, a la taille des paupieres du modele : ceux de l'atlas, plus petits, restent a l'interieur.
function eyesOf({ points, faces }) {
  const both = [...faces['helper-l-eye'], ...faces['helper-r-eye']], smooth = subdivide(points, both), marks = [];
  for (const g of ['helper-l-eye', 'helper-r-eye']) {
    const b = new THREE.Box3().setFromPoints([...new Set(faces[g].flat())].map(i => points[i])), c = b.getCenter(V()), r = b.getSize(V()).x / 2;
    marks.push([c.x, c.y, b.max.z, r * 0.47, r * 0.47, r * 0.6, 2], [c.x, c.y, b.max.z, r * 0.2, r * 0.2, r * 0.5, 3]);
  }
  return { geometry: triangles(smooth.points, smooth.faces), marks };
}

// Morphologie retenue : adulte, poids un peu au-dessus de la moyenne du modele. Tout est global.
export const SHAPE = {
  depth: 1.12, calf: 1.12, arm: 1.12, hand: 1.03, cover: 0.012,
  morph: { [`${M}universal-female-young-averagemuscle-averageweight`]: 0.6, [`${M}universal-female-young-averagemuscle-maxweight`]: 0.4, 'breast/female-young-averagemuscle-averageweight-averagecup-maxfirmness': 0.5 },
};

export function buildEnvelope(dir, parts, pose, shape = SHAPE) {
  const points = name => cloud(parts.find(p => p.name === name).geometry), { t, eyes } = landmarks(points, pose);
  even(t);
  // Dos du modele nu, au milieu, contre l'arriere des vertebres et du sacrum : l'ecart donne la posture.
  const bare = envelope(dir, t, shape), rows = [], back = (list, y) => list.reduce((m, p) => (Math.abs(p.x) < 0.012 && Math.abs(p.y - y) < 0.012 ? Math.min(m, p.z) : m), Infinity);
  const spine = parts.filter(p => /vertebra|VH_F_sacrum/.test(p.name)).flatMap(p => cloud(p.geometry)), used = [...new Set(bare.faces.body.flat())].filter(i => bare.arm[i] < 0.05).map(i => bare.points[i]);
  for (let y = t.hip.L.y - 0.02; y < t.shoulder.L.y + 0.1; y += 0.01) { const a = back(spine, y), b = back(used, y); if (Number.isFinite(a) && Number.isFinite(b)) rows.push([y, a - (shape.cover || 0.014) - b]); }
  const stance = y => { let s = 0, n = 0; for (const [at, d] of rows) { const w = Math.exp(-(((y - at) / 0.075) ** 2)); s += w * d; n += w; } const low = step(t.hip.L.y - 0.10, t.hip.L.y + 0.10, y), high = 1 - step(t.shoulder.L.y - 0.02, t.shoulder.L.y + 0.07, y); return n > 1e-6 ? s / n * low * high : 0; };
  console.log('  posture (mm) :', [0, 0.1, 0.2, 0.3, 0.4, 0.5].map(h => (stance(t.hip.L.y + h) * 1000).toFixed(0)).join(' '));
  const H = t.top + 0.008 - Math.min(...bare.points.filter((_, i) => i < 13000).map(p => p.y));
  console.log('  sujet : taille', H.toFixed(3), Object.entries({ cheville: t.ankle, genou: t.knee, hanche: t.hip, epaule: t.shoulder }).map(([k, v]) => `${k} ${((v.L.y - t.ankle.L.y + 0.039 * H) / H).toFixed(3)}`).join(' '), 'demi-hanches', t.hip.L.x.toFixed(3), 'demi-epaules', t.shoulder.L.x.toFixed(3));
  const model = envelope(dir, t, { ...shape, stance }), { body } = model.faces;
  easeArmpit(model, 26);
  untangle(model.points, body, p => Math.abs(p.x) > 0.3 || p.y < 0.03, 12);
  const eyeball = new THREE.Box3().setFromPoints([...new Set(model.faces['helper-l-eye'].flat())].map(i => model.points[i])).getSize(V());
  console.log('  oeil du modele', eyeball.toArray().map(x => (x * 500).toFixed(1)).join(' '), 'mm de rayon ; atlas', box(points('VH_F_sclera_L')).getSize(V()).toArray().map(x => (x * 500).toFixed(1)).join(' '));
  for (const S of ['L', 'R']) { const n = box(points(`VH_F_nipple_${S}`)).getCenter(V()), m = marksOf(dir, model)[S === 'L' ? 0 : 1]; console.log(`  mamelon ${S} : ecart atlas - silhouette ${n.toArray().map((x, k) => ((x - m[k]) * 1000).toFixed(0)).join(' ')} mm`); }
  const fine = faces => { const a = subdivide(model.points, faces), b = subdivide(a.points, a.faces); return triangles(b.points, b.faces); };
  return { closed: insideTest(fine(body)), skin: fine(outerFaces(model.points, body)), ...hairOf(dir, model, t.eye), eyes: eyesOf(model), marks: marksOf(dir, model), model, t };
}
