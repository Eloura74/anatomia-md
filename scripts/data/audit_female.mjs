// Controle chiffre du corps feminin : lit l'atlas construit et, si les sources sont donnees, verifie que rien d'interne n'a ete deforme.
// usage : node audit_female.mjs <dossier de l'atlas> [rapport.json] [3d-vh-f-united.glb] [every_body_female.glb]
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { decodePart } from '../../web/src/engine/geometry.js';
import { MeshoptDecoder } from 'meshoptimizer/decoder';

await MeshoptDecoder.ready;
const V = (...a) => new THREE.Vector3(...a), mm = x => +(x * 1000).toFixed(1), quantile = (l, q) => l[Math.floor(q * (l.length - 1))];
const WAYS = Array.from({ length: 26 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 26, r = Math.sqrt(1 - y * y), a = i * 2.39996; return V(Math.cos(a) * r, y, Math.sin(a) * r); });

export function read(dir) {
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'atlas.json'), 'utf8')), layers = {};
  const parts = meta.parts.map(part => {
    layers[part.layer] ||= new Uint8Array(fs.readFileSync(path.join(dir, `layer${part.layer}.bin`)));
    const g = decodePart(part.mesh, layers[part.layer]), raw = g.attributes.position, p = new Float32Array(raw.count * 3), v = V(), scale = g.userData.matrix;
    for (let i = 0; i < raw.count; i++) { v.fromBufferAttribute(raw, i); if (scale) v.applyMatrix4(scale); v.toArray(p, i * 3); }
    return { ...part, p, index: Uint32Array.from(g.index.array) };
  });
  return { meta, parts };
}

// Sommets confondus soudes : la topologie se juge sur la forme, pas sur le decoupage du fichier.
function weld({ p, index }) {
  const id = new Map(), at = new Uint32Array(p.length / 3), q = [];
  for (let i = 0; i < at.length; i++) { const k = `${Math.round(p[i * 3] * 5e4)},${Math.round(p[i * 3 + 1] * 5e4)},${Math.round(p[i * 3 + 2] * 5e4)}`; if (!id.has(k)) { id.set(k, q.length / 3); q.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); } at[i] = id.get(k); }
  const tri = [];
  let flat = 0;
  for (let t = 0; t < index.length; t += 3) { const f = [at[index[t]], at[index[t + 1]], at[index[t + 2]]]; if (new Set(f).size < 3) flat++; else tri.push(...f); }
  return { p: new Float32Array(q), index: new Uint32Array(tri), flat };
}

export function topology(part, detail) {
  const m = weld(part), n = m.index.length / 3, edges = new Map(), normal = [], a = V(), b = V(), c = V(), root = Int32Array.from({ length: m.p.length / 3 }, (_, i) => i);
  const find = i => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  let flipped = 0;
  for (let t = 0; t < n; t++) {
    const f = m.index.subarray(t * 3, t * 3 + 3);
    a.fromArray(m.p, f[0] * 3); b.fromArray(m.p, f[1] * 3); c.fromArray(m.p, f[2] * 3);
    normal.push(b.clone().sub(a).cross(c.clone().sub(a)).normalize());
    for (let k = 0; k < 3; k++) { const x = f[k], y = f[(k + 1) % 3], key = x < y ? x * 1e7 + y : y * 1e7 + x; (edges.get(key) || edges.set(key, []).get(key)).push(x < y ? t : -t - 1); root[find(x)] = find(y); }
  }
  const pieces = new Map();
  for (let t = 0; t < n; t++) { const r = find(m.index[t * 3]); pieces.set(r, (pieces.get(r) || 0) + 1); }
  let open = 0, multiple = 0, sharp = 0, folded = 0;
  for (const l of edges.values()) {
    if (l.length === 1) open++; else if (l.length > 2) multiple++; else {
      if (l[0] >= 0 === l[1] >= 0) flipped++;
      const [x, y] = l.map(i => normal[i < 0 ? -i - 1 : i]), d = x.dot(y);
      if (d < 0.5) sharp++; if (d < -0.5) folded++;
    }
  }
  // Auto-intersections : triangles qui se coupent sans partager de sommet.
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.p, 3)); g.setIndex(new THREE.BufferAttribute(m.index.slice(), 1));
  const bvh = new MeshBVH(g), order = g.index.array, one = new THREE.Triangle(), box = new THREE.Box3(), crossing = new Set(), spots = [], corners = new Set(), hit = V(), dir = V(), ray = new THREE.Ray();
  const cuts = (t1, t2) => [[t1, t2], [t2, t1]].some(([s, o]) => [[s.a, s.b], [s.b, s.c], [s.c, s.a]].some(([u, w]) => { const len = u.distanceTo(w); if (len < 1e-7) return false; ray.origin.copy(u); ray.direction.copy(dir.copy(w).sub(u).divideScalar(len)); return ray.intersectTriangle(o.a, o.b, o.c, false, hit) && hit.distanceTo(u) < len; }));
  for (let t = 0; t < n; t++) {
    const f = [order[t * 3], order[t * 3 + 1], order[t * 3 + 2]];
    one.a.fromArray(m.p, f[0] * 3); one.b.fromArray(m.p, f[1] * 3); one.c.fromArray(m.p, f[2] * 3);
    box.setFromPoints([one.a, one.b, one.c]);
    bvh.shapecast({ intersectsBounds: q => q.intersectsBox(box), intersectsTriangle: (other, i) => {
      if (i <= t || [0, 1, 2].some(k => f.includes(order[i * 3 + k])) || !cuts(one, other)) return false;
      crossing.add(t); crossing.add(i); if (detail) { spots.push([one.a.x, one.a.y, one.a.z]); for (const v of [...f, ...[0, 1, 2].map(k => order[i * 3 + k])]) corners.add(v); }
      return false;
    } });
  }
  return { triangles: n, morceaux: pieces.size, plusGrand: +(Math.max(...pieces.values()) / n).toFixed(4), aplatis: m.flat, bordsOuverts: open, aretesMultiples: multiple, sensIncoherent: flipped,
    anglesVifs: +(sharp / edges.size).toFixed(5), replis: folded, trianglesCroises: crossing.size, ...(detail ? { all: spots, corners: [...corners].map(v => V().fromArray(m.p, v * 3)) } : {}) };
}

export function shell({ p, index }) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p.slice(), 3)); g.setIndex(new THREE.BufferAttribute(index.slice(), 1));
  const bvh = new MeshBVH(g), ray = new THREE.Ray();
  return { bvh, geometry: g,
    // Dedans si presque aucun rayon ne s'echappe (la bouche et les paupieres laissent de minces ouvertures).
    inside: q => { let free = 0; for (const d of WAYS) { ray.origin.copy(q); ray.direction.copy(d); if (!bvh.raycastFirst(ray, THREE.DoubleSide) && ++free > 2) return false; } return true; },
    distance: q => bvh.closestPointToPoint(q).distance };
}

// Profil d'un membre : perimetre de sections perpendiculaires a son axe, tous les 5 mm. Une marche se voit a un saut de pente.
export function limbProfile(skin, joints, side, reach = 0.13) {
  const cut = (at, dir, reach) => {
    const { p, index } = skin, a = V(), b = V(), segments = [], near = i => a.fromArray(p, i * 3).sub(at);
    for (let t = 0; t < index.length; t += 3) {
      const d = [0, 1, 2].map(k => near(index[t + k]).dot(dir)), hit = [];
      if (Math.min(...d) > 0 || Math.max(...d) < 0) continue;
      for (let k = 0; k < 3; k++) { const m = (k + 1) % 3; if ((d[k] < 0) !== (d[m] < 0)) hit.push(b.fromArray(p, index[t + k] * 3).clone().lerp(a.fromArray(p, index[t + m] * 3), d[k] / (d[k] - d[m]))); }
      if (hit.length === 2 && hit[0].distanceTo(at) < reach && side * hit[0].x > 0) segments.push(hit);
    }
    // Seul le contour qui entoure l'axe : les morceaux voisins (l'autre cuisse, la hanche) sont ecartes par leur distance.
    return segments.reduce((s, [u, w]) => s + u.distanceTo(w), 0);
  };
  const out = [];
  let run = 0;
  for (let j = 0; j < joints.length - 1; j++) {
    const from = joints[j], to = joints[j + 1], long = from.distanceTo(to), n = Math.round(long / 0.005);
    for (let k = 0; k < n; k++) {
      const s = k / n, at = from.clone().lerp(to, s), before = joints[j - 1], after = joints[j + 2];
      const dir = to.clone().sub(from).normalize();
      // Pres d'une articulation, le plan de coupe tourne progressivement d'un segment a l'autre.
      if (after && s > 0.75) dir.lerp(after.clone().sub(to).normalize(), (s - 0.75) * 2); else if (before && s < 0.25) dir.lerp(from.clone().sub(before).normalize(), 0.5 - s * 2);
      out.push([run + s * long, cut(at, dir.normalize(), reach)]);
    }
    run += long;
  }
  const change = out.slice(2, -2).map((_, i) => { const a = (out[i + 2][1] - out[i][1]) / 0.01, b = (out[i + 4][1] - out[i + 2][1]) / 0.01; return [out[i + 2][0], Math.abs(b - a), a]; });
  const worst = change.reduce((a, b) => (b[1] > a[1] ? b : a));
  return { perimetresCm: out.filter((_, i) => i % 10 === 0).map(o => +(o[1] * 100).toFixed(1)), penteMax: +Math.max(...change.map(c => Math.abs(c[2]))).toFixed(2), rupture: +worst[1].toFixed(2), a: +worst[0].toFixed(2) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, out, glb, ctGlb] = process.argv.slice(2), { parts } = read(dir), by = en => parts.find(p => p.en === en), report = {};
  const skin = by('skin'), body = shell(skin), v = V();
  const size = part => { const b = new THREE.Box3().setFromArray(part.p); return { b, s: b.getSize(V()), c: b.getCenter(V()) }; };
  const { all, corners, ...shape } = topology(skin, true);
  report.topologie = { ...shape, croisementsHorsVisage: all.filter(([x, y]) => y < 1.4 || Math.abs(x) > 0.15).length };

  // Pieces hors de l'enveloppe : tous les sommets, seuil d'un millimetre (precision du fichier et de la simplification).
  const loose = [], depth = {};
  for (const part of parts) {
    if (part.src === 'mh' || /nipple|areola/.test(part.en)) continue;
    const n = part.p.length / 3, step = Math.max(1, Math.floor(n / 6000)), inner = [];
    let far = 0, off = 0, seen = 0;
    for (let i = 0; i < n; i += step) { v.fromArray(part.p, i * 3); seen++; const d = body.distance(v); if (body.inside(v)) inner.push(d); else if (d > 0.001) { off++; far = Math.max(far, d); } }
    if (off) loose.push({ piece: part.en, part: +(100 * off / seen).toFixed(2), mm: mm(far) });
    if (part.layer === 2) { inner.sort((a, b) => a - b); depth[part.en] = { min: mm(inner[0] || 0), mediane: mm(quantile(inner, 0.5) || 0) }; }
  }
  report.hors = loose.sort((a, b) => b.mm - a.mm);
  report.pieces = parts.length;
  report.horsParSysteme = Object.fromEntries([[1, 'muscles'], [2, 'os'], [3, 'arteres'], [4, 'veines'], [5, 'nerfs'], [6, 'organes']].map(([layer, name]) => { const all = parts.filter(p => p.layer === layer), out = loose.filter(l => all.some(p => p.en === l.piece)); return [name, `${(out.reduce((s, l) => s + l.part, 0) / all.length).toFixed(1)} % des points, ${Math.max(0, ...out.map(l => l.mm))} mm au plus`]; }));
  // Profil des membres, et hauteurs des articulations en fraction de la taille.
  const { joints } = read(dir).meta.outline, J = k => V(...joints[k]), tall = size(skin).s.y;
  report.jambe = limbProfile(skin, [J('hip').lerp(J('knee'), 0.22), J('knee'), J('ankle')], 1);
  report.bras = limbProfile(skin, [J('shoulder').lerp(J('elbow'), 0.4), J('elbow'), J('wrist')], 1, 0.075);
  report.articulations = Object.fromEntries(['ankle', 'knee', 'hip', 'shoulder'].map(k => [k, +(joints[k][1] / tall).toFixed(3)]));
  report.epaisseur = Object.fromEntries(['skull', 'left clavicle', 'left humerus', 'right humerus', 'left forearm bones', 'right forearm bones', 'left hand bones', 'right hand bones', 'sternum', 'left femur', 'left tibia', 'left foot bones', 'right foot bones'].filter(n => depth[n]).map(n => [n, depth[n]]));

  // Proportions : gauche contre droite, et rapports du corps entier.
  const pairs = [];
  for (const part of parts) if (part.layer === 2 && part.en.startsWith('left ')) { const o = by(part.en.replace('left ', 'right ')); if (o) { const a = size(part).s, b = size(o).s; const gap = Math.max(...['x', 'y', 'z'].map(k => Math.abs(a[k] - b[k]))); if (gap > 0.012) pairs.push({ os: part.en.slice(5), ecartMm: mm(gap) }); } }
  report.asymetries = pairs.sort((a, b) => b.ecartMm - a.ecartMm);
  const H = size(skin).s.y, wide = (y, t = 0.004) => { let w = 0; for (let i = 0; i < skin.p.length; i += 3) if (Math.abs(skin.p[i + 1] - y) < t && Math.abs(skin.p[i]) < 0.26) w = Math.max(w, Math.abs(skin.p[i])); return w * 2; };
  const skull = size(by('skull'));
  report.proportions = { taille: +H.toFixed(3), teteSurTaille: +((H - skull.b.min.y) / H).toFixed(3), largeurBassin: mm(wide(H * 0.5)), basDuCrane: +skull.b.min.y.toFixed(3) };
  // Symetrie de l'enveloppe : distance de chaque point a son reflet.
  const mirror = [];
  for (let i = 0; i < skin.p.length; i += 3 * 25) mirror.push(body.distance(v.set(-skin.p[i], skin.p[i + 1], skin.p[i + 2])));
  mirror.sort((a, b) => a - b); report.symetriePeauMm = { mediane: mm(quantile(mirror, 0.5)), p95: mm(quantile(mirror, 0.95)), max: mm(mirror.at(-1)) };

  if (glb) {
    // Fidelite : chaque piece interne doit garder les dimensions de sa source et le meme decalage que toutes les autres.
    const { readGlb } = await import('./hra.mjs'), want = new Map();
    for (const f of [glb, ctGlb].filter(Boolean)) { const s = readGlb(f); for (const x of s.found) { const key = f === ctGlb ? `CT_${x.name.replace(/^.*?__/, '')}` : x.name; if (parts.some(p => p.id === key)) want.set(key, { p: s.geometry(x.node).positions, ct: f === ctGlb }); } }
    const shift = [], bad = [];
    for (const part of parts) { const w = want.get(part.id); if (!w || part === skin) continue; const a = size(part), b = size(w), s = b.s, c = w.ct ? V(0.004 - b.c.x, b.c.y - 0.869, -b.c.z - 0.074) : b.c; part.gap = Math.max(...['x', 'y', 'z'].map(k => Math.abs(a.s[k] - s[k]))); if (part.src !== 'pos') shift.push([part, a.c.clone().sub(c)]); if (part.src !== 'pos' && part.gap > 0.004) bad.push({ piece: part.en, mm: mm(part.gap) }); }
    const mid = ['x', 'y', 'z'].map(k => quantile(shift.map(s => s[1][k]).sort((a, b) => a - b), 0.5));
    const moved = shift.filter(([, d]) => Math.hypot(d.x - mid[0], d.y - mid[1], d.z - mid[2]) > 0.003).map(([p, d]) => ({ piece: p.en, mm: mm(Math.hypot(d.x - mid[0], d.y - mid[1], d.z - mid[2])) }));
    report.fidelite = { comparees: shift.length, dimensionsChangees: bad, deplacees: moved, os: parts.filter(p => p.src === 'pos').map(p => p.en) };
  }
  if (out) fs.writeFileSync(out, JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report, null, 1));
}
