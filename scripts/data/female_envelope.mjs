// Enveloppe corporelle feminine : le corps modele de MakeHuman (CC0 1.0, github.com/makehumancommunity/mpfb2) est ajuste
// autour du squelette et des organes, qui ne bougent pas. C'est une silhouette DESSINEE, pas un releve anatomique.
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
  'breast/female-young-averagemuscle-averageweight-maxcup-averagefirmness': 0.28, 'breast/female-young-averagemuscle-averageweight-averagecup-maxfirmness': 0.4,
  'expression/units/caucasian/eye-left-closure': 1, 'expression/units/caucasian/eye-right-closure': 1,
};

function load(dir) {
  const v = [], faces = {}, groups = {};
  let g = '';
  for (const line of fs.readFileSync(path.join(dir, '3dobjs/base.obj'), 'utf8').split('\n')) {
    const a = line.trim().split(/\s+/);
    if (a[0] === 'v') v.push(V(+a[1], +a[2], +a[3]));
    else if (a[0] === 'g') g = a[1];
    else if (a[0] === 'f') { const f = a.slice(1).map(x => parseInt(x, 10) - 1); (faces[g] ||= []).push(f); (groups[g] ||= new Set()); f.forEach(i => groups[g].add(i)); }
  }
  for (const [name, w] of Object.entries(MORPH)) {
    for (const line of zlib.gunzipSync(fs.readFileSync(path.join(dir, `targets/${name}.target.gz`))).toString().split('\n')) {
      const [i, x, y, z] = line.trim().split(/\s+/);
      if (!z || i.startsWith('#')) continue;
      v[+i].x += w * +x; v[+i].y += w * +y; v[+i].z += w * +z;
    }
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

// target : reperes mesures sur le squelette (voir landmarks).
function envelope(dir, target) {
  const mh = load(dir), { joint } = mh, rule = {};
  const size = (target.shoulder.L.y - target.ankle.L.y) / (joint('l-shoulder').y - joint('l-ankle').y);
  // Tronc : la hauteur, la largeur et la profondeur suivent les hanches, les epaules et la base du crane.
  const hip = joint('l-upper-leg'), sh = joint('l-shoulder'), eye = joint('l-eye'), mid = (o, k) => (o.L[k] + (k === 'x' ? -1 : 1) * o.R[k]) / 2;
  const top = Math.max(...mh.faces.body.flat().map(i => mh.v[i].y));
  const knots = [ // y du modele -> [y, demi-largeur, z, echelle z]
    [hip.y, [mid(target.hip, 'y'), mid(target.hip, 'x') / hip.x, mid(target.hip, 'z') - hip.z * size]],
    [sh.y, [mid(target.shoulder, 'y'), mid(target.shoulder, 'x') / sh.x, mid(target.shoulder, 'z') - sh.z * size]],
  ];
  const head = { y: (target.top + 0.008 - target.eye.y) / (top - eye.y), x: target.eye.x / eye.x };
  console.log('enveloppe : echelle', size.toFixed(4), 'hanches', knots[0][1][1].toFixed(4), 'epaules', knots[1][1][1].toFixed(4), 'tronc', ((knots[1][1][0] - knots[0][1][0]) / (sh.y - hip.y)).toFixed(4), 'tete x/y', head.x.toFixed(4), head.y.toFixed(4));
  const hs = target.headScale || (head.x + head.y) / 2;
  const headAt = p => V(p.x * hs, target.eye.y + (p.y - eye.y) * hs, target.eye.z + (p.z - eye.z) * hs);
  const chin = joint('head').y;
  const trunk = p => { const [y, sx, z] = lerpKnots(knots, Math.min(p.y, sh.y)), extra = Math.max(0, p.y - sh.y); return V(p.x * sx, y + extra * size * (0.85 - 0.3 * Math.min(1, Math.max(0, (Math.abs(p.x) * sx - 0.05) / 0.08))), z + p.z * size); };
  // Le cou passe en douceur du tronc a la tete.
  const body = p => { const t = Math.min(1, Math.max(0, (p.y - sh.y - 0.1) / (chin - sh.y - 0.1))), s = t * t * (3 - 2 * t); return trunk(p).lerp(headAt(p), s); };

  for (const [S, s] of [['L', 'l'], ['R', 'r']]) {
    const j = n => joint(`${s}-${n}`), T = n => target[n][S], front = V(0, 0, 1);
    const set = (names, m) => names.forEach(n => { rule[`${n}.${S}`] = m; });
    const legs = [['upperleg01', 'upperleg02'], 'upper-leg', 'knee', 'hip', 'knee'], shin = [['lowerleg01', 'lowerleg02'], 'knee', 'ankle', 'knee', 'ankle'];
    for (const [names, a, b, c, d] of [legs, shin]) set(names, segment(j(a), j(b), front, T(c), T(d), front, size * 1.04));
    const feet = Object.keys(mh.bones).filter(n => n.endsWith(`.${S}`) && /^(foot|toe)/.test(n)).map(n => n.slice(0, -2));
    // Pied a plat : meme pente que dans le modele, seulement tourne et mis a la longueur du squelette.
    const own = j('toe-2-4').sub(j('ankle')), goal = T('toe').clone().sub(T('ankle')), k = Math.hypot(goal.x, goal.z) / Math.hypot(own.x, own.z);
    const flatToe = T('ankle').clone().add(V(goal.x, own.y * k, goal.z));
    set(feet, segment(j('ankle'), j('toe-2-4'), V(0, 1, 0), T('ankle'), flatToe, V(0, 1, 0), size));
    // Paume : normale prise entre l'index et l'auriculaire, des deux cotes.
    const rays = T('fingers'), sign = S === 'L' ? 1 : -1;
    const normal = (w, a, b) => a.clone().sub(w).cross(b.clone().sub(w)).multiplyScalar(sign).normalize();
    const palmA = normal(j('hand'), j('finger-2-1'), j('finger-5-1')), base = r => r.at(-13), palmC = normal(T('wrist'), base(rays[1]), base(rays[4]));
    // Le bras tourne progressivement jusqu'a la main.
    set(['upperarm01', 'upperarm02'], segment(j('shoulder'), j('elbow'), front, T('shoulder'), T('elbow'), front, size * 0.88));
    const a = j('elbow'), b = j('hand'), c = T('elbow'), d = T('wrist');
    const refC = b.clone().sub(a).normalize(), axis = d.clone().sub(c).normalize();
    const swing = new THREE.Quaternion().setFromUnitVectors(refC, axis), plain = palmA.clone().applyQuaternion(swing), flat = v => v.clone().addScaledVector(axis, -v.dot(axis)).normalize();
    const twist = Math.atan2(flat(plain).cross(flat(palmC)).dot(axis), flat(plain).dot(flat(palmC)));
    const roll = k => segment(a, b, palmA, c, d, plain.clone().applyAxisAngle(axis, twist * k), size * 0.92);
    set(['lowerarm01'], roll(0.35)); set(['lowerarm02'], roll(0.75));
    console.log(`  ${S} : torsion de l'avant-bras ${(twist * 57.3).toFixed(0)}°`);
    for (let f = 1; f <= 5; f++) {
      const ray = rays[f - 1], J = [1, 2, 3, 4].map(k => j(`finger-${f}-${k}`)), wrist = j('hand');
      const total = ray.slice(1).reduce((n, p, i) => n + p.distanceTo(ray[i]), 0);
      const own = [wrist, ...J], sum = own.slice(1).reduce((n, p, i) => n + p.distanceTo(own[i]), 0), scale = total / sum;
      const at = s => { let left = Math.max(0, Math.min(total, s)), i = 1; while (i < ray.length - 1 && ray[i].distanceTo(ray[i - 1]) < left) left -= ray[i].distanceTo(ray[i++ - 1]); return ray[i - 1].clone().lerp(ray[i], left / ray[i].distanceTo(ray[i - 1])); };
      let run = 0;
      const goal = own.map((p, i) => at(run += i ? p.distanceTo(own[i - 1]) * scale : 0));
      const refA = f === 1 ? palmA : palmA, refT = palmC;
      if (f > 1) set([`metacarpal${f - 1}`], segment(own[0], own[1], refA, goal[0], goal[1], refT, size));
      for (let k = 1; k <= 3; k++) set([`finger${f}-${k}`], segment(own[k], own[k + 1], refA, goal[k], goal[k + 1], refT, size * 1.12));
      if (f === 3) set(['wrist'], segment(own[0], own[1], refA, goal[0], goal[1], refT, size));
    }
  }
  // Melange selon les poids du squelette MakeHuman.
  const out = mh.v.map(() => V()), sum = new Float32Array(mh.v.length);
  for (const [bone, list] of Object.entries(mh.weights)) {
    const m = rule[bone];
    for (const [i, w] of list) { out[i].addScaledVector(m ? mh.v[i].clone().applyMatrix4(m) : body(mh.v[i]), w); sum[i] += w; }
  }
  out.forEach((p, i) => (sum[i] ? p.divideScalar(sum[i]) : p.copy(body(mh.v[i]))));
  // Part du bras dans chaque point.
  const arm = new Float32Array(mh.v.length);
  for (const [bone, list] of Object.entries(mh.weights)) if (/^(upperarm|lowerarm|wrist|metacarpal|finger)/.test(bone)) for (const [i, w] of list) arm[i] += w;
  return { points: out, faces: mh.faces, arm };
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

// Tranche par tranche, deplace et elargit le tronc et la tete pour entourer ce qu'ils contiennent. Deformation douce.
function wrapTrunk({ points, faces, arm }, inner, hipY, neckY, eyeZ) {
  const step = 0.01, low = hipY - 0.16, high = Math.max(...points.map(p => p.y)), n = Math.ceil((high - low) / step) + 1;
  const used = [...new Set(faces.body.flat())], blank = () => Array.from({ length: n }, () => ({ w: 0, back: Infinity, front: -Infinity, c: 0 }));
  const own = blank(), need = blank(), at = y => Math.round((y - low) / step);
  const add = (rows, x, y, z, reach) => { for (let k = at(y) - reach; k <= at(y) + reach; k++) if (rows[k]) { const r = rows[k]; r.w = Math.max(r.w, Math.abs(x)); r.back = Math.min(r.back, z); if (Math.abs(x) < 0.05) r.front = Math.max(r.front, z); } };
  for (const i of used) if (arm[i] < 0.05) add(own, points[i].x, points[i].y, points[i].z, 1);
  for (const { positions: q, name, breast } of inner) if (!/humerus|forearm|hand|scapula|clavic|^AND/.test(name) && !breast) for (let i = 0; i < q.length; i += 3) add(need, q[i], q[i + 1], q[i + 2], 1);
  // Par tranche : largeur, decalage et profondeur voulus.
  const rows = own.map((o, k) => {
    const y = low + k * step, i = need[k], headed = y > neckY;
    if (!Number.isFinite(o.back) || !Number.isFinite(i.back) || !Number.isFinite(o.front) || !Number.isFinite(i.front)) return null;
    const sx = Math.max(0.9, (i.w + (headed ? 0.007 : 0.006)) / o.w), back = i.back - 0.009, front = Math.max(i.front + 0.008, o.front + (back - o.back) * 0.8);
    return { sx, back: Math.min(back, o.back + 0.012), front, ob: o.back, of: o.front };
  });
  for (let k = 1; k < n; k++) rows[k] ||= rows[k - 1];
  for (let k = n - 2; k >= 0; k--) rows[k] ||= rows[k + 1];
  // Largeur du tronc : un profil tendu sur le bassin et les cotes, sans creux entre deux obstacles.
  let wide = rows.map((r, k) => r.sx * own[k].w);
  const floor = wide.slice(), a0 = at(hipY - 0.02), a1 = at(neckY - 0.33);
  for (let p = 0; p < 160; p++) wide = wide.map((x, k) => (k <= a0 || k >= a1 ? x : Math.max(floor[k], (wide[k - 1] + 2 * x + wide[k + 1]) / 4)));
  rows.forEach((r, k) => { if (own[k].w > 0) r.sx = wide[k] / own[k].w; });
  let sx = rows.map(r => r.sx), sz = rows.map(r => Math.min(1.35, Math.max(0.9, (r.front - r.back) / (r.of - r.ob)))), dz = rows.map((r, k) => r.back - r.ob * sz[k]);
  // La tete garde ses proportions : une seule echelle.
  const from = at(neckY + 0.03), whole = (list, f) => { const v = f(list.slice(from, n - 3)); for (let k = from; k < n; k++) list[k] = v; };
  const mid = l => [...l].sort((a, b) => a - b)[Math.floor(l.length * 0.6)];
  whole(sx, mid);
  // L'arriere du crane tient dans la tete, et les paupieres passent devant les yeux.
  const skull = rows.slice(from + 5, n - 3).reduce((a, r) => (r.back - r.ob < a.back - a.ob ? r : a)), deep = Math.max(1, (eyeZ + 0.005 - skull.back - 0.003) / (eyeZ - skull.ob));
  for (let k = from; k < n; k++) { sz[k] = deep; dz[k] = eyeZ + 0.005 - eyeZ * deep; }
  const soft = l => { let a = l; for (let p = 0; p < 14; p++) a = a.map((x, k) => (a[Math.max(0, k - 1)] + 2 * x + a[Math.min(n - 1, k + 1)]) / 4); return a; };
  sx = soft(sx); sz = soft(sz); dz = soft(dz);
  console.log('  tranches (largeur, profondeur, recul mm) :', [0, 10, 20, 30, 40, 50, 60, 70, 80, 90].filter(k => k < n).map(k => `${(low + k * step).toFixed(2)}:${sx[k].toFixed(2)}/${sz[k].toFixed(2)}/${((dz[k] + rows[k].ob * (sz[k] - 1)) * 1000).toFixed(0)}`).join(' '));
  points.forEach((p, i) => {
    const f = Math.min(n - 1.001, Math.max(0, (p.y - low) / step)), k = Math.floor(f), u = f - k, l = a => a[k] + (a[k + 1] - a[k]) * u;
    const fade = Math.min(1, Math.max(0, (p.y - low) / 0.16)), w = (1 - arm[i]) * fade * fade * (3 - 2 * fade);
    // Bras et epaules : pas d'elargissement, leur place vient des os.
    p.x += p.x * (l(sx) - 1) * w; p.z += (p.z * (l(sz) - 1) + l(dz)) * w;
  });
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

// Retouche locale : la peau s'ecarte la ou une piece affleure encore. Le deplacement est etale puis lisse.
// inner : [{ positions, margin, most }].
function makeRoom(points, faces, inner, { rounds = 8, spread = 5, peak = 0.85 } = {}) {
  const near = points.map(() => new Set()), used = new Uint8Array(points.length);
  faces.forEach(f => f.forEach((a, k) => { const b = f[(k + 1) % f.length]; near[a].add(b); near[b].add(a); used[a] = 1; }));
  const ray = new THREE.Ray(), lists = near.map(s => [...s]), start = points.map(p => p.clone()), dir = V(), q = V(), total = new Float32Array(points.length);
  const index = []; faces.forEach(f => { index.push(f[0], f[1], f[2]); if (f.length > 3) index.push(f[0], f[2], f[3]); });
  const normals = () => {
    const out = points.map(() => V()), A = V(), B = V(), C = V();
    for (let t = 0; t < index.length; t += 3) { A.copy(points[index[t]]); const c = B.copy(points[index[t + 1]]).sub(A).cross(C.copy(points[index[t + 2]]).sub(A)); for (let k = 0; k < 3; k++) out[index[t + k]].add(c); }
    return out.map(v => v.normalize());
  };
  const smooth = (list, passes) => { let a = list; for (let k = 0; k < passes; k++) a = a.map((x, i) => (lists[i].length ? 0.4 * x + 0.6 * lists[i].reduce((s, j) => s + a[j], 0) / lists[i].length : x)); return a; };
  // Directions prises sur la forme de depart et lissees : dans un pli, elles ne se croisent pas.
  let way = normals();
  for (let k = 0; k < 6; k++) way = way.map((v, i) => { const s = v.clone(); for (const j of lists[i]) s.add(way[j]); return s.normalize(); });
  // Deux doigts voisins ne doivent pas se traverser : chacun avance de moins de la moitie de l'espace qui les separe.
  const free = (() => {
    const g = new THREE.BufferGeometry(), flat = new Float32Array(points.length * 3);
    points.forEach((p, i) => p.toArray(flat, i * 3));
    g.setAttribute('position', new THREE.BufferAttribute(flat, 3)); g.setIndex(index.slice());
    const bvh = new MeshBVH(g);
    return points.map((p, i) => { if (!used[i]) return 0; ray.origin.copy(p).addScaledVector(way[i], 2e-4); ray.direction.copy(way[i]); const hit = bvh.raycastFirst(ray, THREE.DoubleSide); return hit && hit.distance < 0.08 ? hit.distance * 0.42 : Infinity; });
  })();
  for (let round = 0; round < rounds; round++) {
    const g = new THREE.BufferGeometry(), flat = new Float32Array(points.length * 3);
    points.forEach((p, i) => p.toArray(flat, i * 3));
    g.setAttribute('position', new THREE.BufferAttribute(flat, 3)); g.setIndex(index.slice());
    const bvh = new MeshBVH(g), order = g.index.array, normal = normals(), push = new Float32Array(points.length);
    let count = 0, worst = 0, who = '';
    for (const { positions, margin, most, name } of inner) for (let i = 0; i < positions.length; i += 3) {
      q.fromArray(positions, i);
      const hit = bvh.closestPointToPoint(q, {}, 0, 0.06);
      if (!hit) continue;
      const tri = [0, 1, 2].map(k => order[hit.faceIndex * 3 + k]);
      dir.copy(normal[tri[0]]).add(normal[tri[1]]).add(normal[tri[2]]).normalize();
      const side = dir.dot(q.clone().sub(hit.point)) / (hit.distance || 1);
      if (hit.distance > 0.001 && Math.abs(side) < 0.75) continue; // pli : direction incertaine
      // Pres d'un pli, la normale trompe : un point dont aucun rayon ne s'echappe est dedans.
      const out = side > 0 && WAYS.some(d => { ray.origin.copy(q); ray.direction.copy(d); return !bvh.raycastFirst(ray, THREE.DoubleSide); });
      const need = (out ? hit.distance : -hit.distance) + margin;
      if (need <= 0) continue;
      count++; if (need > worst) { worst = need; who = name; }
      for (const k of tri) push[k] = Math.max(push[k], Math.min(need, most - total[k]));
    }
    if (!round || round === rounds - 1) console.log(`  retouche ${round + 1} : ${count} points, au plus ${(worst * 1000).toFixed(0)} mm (${who})`);
    let field = Float32Array.from(push);
    for (let k = 0; k < spread; k++) field = smooth(field, 1).map((x, i) => Math.max(x, push[i] * peak));
    field.forEach((x, i) => { total[i] = Math.min(free[i], total[i] + x * 0.7); });
    const eased = smooth(total, 2);
    points.forEach((p, i) => p.copy(start[i]).addScaledVector(way[i], Math.min(free[i], eased[i])));
  }
  return points;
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
    t.ankle[S] = mean(tibia.filter(p => p.y < ankle + 0.02));
    t.toe[S] = mean(foot.filter(p => p.z > tip - 0.012));
    for (const k of ['shoulder', 'elbow', 'wrist', 'fingers']) t[k][S] = pose[S][k];
  }
  const eyes = ['L', 'R'].map(S => box(points(`VH_F_sclera_${S}`)).getCenter(V()));
  t.eye = V((eyes[0].x - eyes[1].x) / 2, (eyes[0].y + eyes[1].y) / 2, (eyes[0].z + eyes[1].z) / 2);
  t.top = Math.max(...points('CT_skull').map(p => p.y));
  return { t, eyes };
}

// Le sein du modele est amene, d'un bloc et en douceur, la ou l'atlas place le mamelon.
function placeBreasts(points, arm, parts) {
  for (const S of ['L', 'R']) {
    const g = S === 'L' ? 1 : -1, goal = box(cloud(parts.find(p => p.name === `VH_F_nipple_${S}`).geometry)).getCenter(V());
    const tip = points.reduce((a, p, i) => (arm[i] < 0.05 && g * p.x > 0.03 && g * p.x < 0.18 && Math.abs(p.y - goal.y) < 0.08 && p.z > a.z ? p : a), V(0, 0, -9)).clone();
    const by = goal.clone().sub(tip);
    points.forEach((p, i) => {
      const u = Math.max(0, 1 - Math.hypot(p.x - tip.x, p.y - tip.y) / 0.13), front = Math.min(1, Math.max(0, (p.z - tip.z + 0.14) / 0.07));
      p.addScaledVector(by, u * u * (3 - 2 * u) * front * front * (3 - 2 * front) * (1 - arm[i]));
    });
    console.log(`  sein ${S} : deplacement ${by.toArray().map(x => (x * 1000).toFixed(0)).join(' ')} mm`);
  }
}

// Autour des mamelons, la peau rejoint celle de l'atlas, dont l'areole et le mamelon sont des pieces a part.
function meetAreola(points, parts, atlasSkin) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(atlasSkin.positions.slice(), 3)); g.setIndex(new THREE.BufferAttribute(atlasSkin.indices.slice(), 1));
  const bvh = new MeshBVH(g);
  for (const S of ['L', 'R']) {
    const nipple = box(cloud(parts.find(p => p.name === `VH_F_nipple_${S}`).geometry)).getCenter(V());
    let moved = 0;
    points.forEach(p => {
      const d = p.distanceTo(nipple);
      if (d > 0.06) return;
      const u = Math.min(1, Math.max(0, (0.06 - d) / 0.035)), goal = bvh.closestPointToPoint(p).point.clone();
      goal.z -= 0.0008;
      moved = Math.max(moved, goal.distanceTo(p));
      p.lerp(goal, u * u * (3 - 2 * u));
    });
    console.log(`  areole ${S} : peau deplacee de ${(moved * 1000).toFixed(0)} mm au plus`);
  }
}

export function buildEnvelope(dir, parts, pose, atlasSkin, probeStage) {
  const points = name => cloud(parts.find(p => p.name === name).geometry), { t, eyes } = landmarks(points, pose);
  const model = envelope(dir, t), { body } = model.faces, inner = [];
  for (const { name, group, geometry } of parts) {
    if (/nipple|areol|ophthalmic|orbital|optic/.test(name) || /VH_F_(eyes|muscles_of_eye|nerves_of_eye)/.test(group)) continue;
    const step = Math.max(1, Math.round(geometry.positions.length / 3 / (group === 'ct' ? 14000 : 4000)));
    // Les paupieres se calent sur les yeux, pas sur les orbites osseuses.
    const kept = cloud(geometry).filter((p, i) => i % step === 0 && !eyes.some(e => Math.hypot(p.x - e.x, p.y - e.y) < 0.024 && p.z > e.z - 0.02));
    const forearm = /forearm|hand_bones/.test(name), foot = /foot/.test(name), muscle = group === 'and';
    inner.push({ name, breast: group === 'VH_F_mammary_gland', positions: new Float32Array(kept.flatMap(p => [p.x, p.y, p.z])), margin: muscle ? 0.002 : forearm || foot ? 0.0025 : 0.005, most: forearm ? 0.02 : foot ? 0.012 : muscle ? 0.032 : 0.035 });
  }
  probeStage?.('pose', model.points, body);
  wrapTrunk(model, inner, t.hip.L.y, 0.655, t.eye.z);
  easeArmpit(model);
  placeBreasts(model.points, model.arm, parts);
  probeStage?.('tronc', model.points, body);
  const limbs = p => Math.abs(p.x) > 0.3 || p.y < 0.03; // ni le visage ni les paupieres closes
  untangle(model.points, body, limbs);
  makeRoom(model.points, body, inner, { rounds: 5, spread: 18, peak: 0.35 });
  untangle(model.points, body, limbs);
  makeRoom(model.points, body, inner);
  untangle(model.points, body, limbs);
  makeRoom(model.points, body, inner.filter(i => /hand|foot|forearm/.test(i.name)), { rounds: 5, spread: 2 });
  untangle(model.points, body, limbs, 8);
  probeStage?.('place', model.points, body);
  const fine = faces => { const a = subdivide(model.points, faces), b = subdivide(a.points, a.faces); meetAreola(b.points, parts, atlasSkin); return triangles(b.points, b.faces); };
  // closed : avec l'interieur de la bouche, pour savoir ce qui est dedans ; skin : ce qui se voit.
  return { closed: insideTest(fine(body)), skin: fine(outerFaces(model.points, body)) };
}
