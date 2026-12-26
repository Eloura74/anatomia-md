// Place le squelette des bras et des pieds, reconstruit d'un scanner (bras croises sur le ventre), dans la pose de la peau
// modelee du Human Reference Atlas. Chaque os garde sa forme ; seules les articulations tournent. La main, livree en un
// bloc aux doigts plies, est depliee le long de l'axe des doigts de la peau. POSITION APPROCHEE, NON VERIFIEE.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { centreTree } from '../../web/src/engine/flow.js';

const V = (...a) => new THREE.Vector3(...a);
const each = (p, fn) => { const v = V(); for (let i = 0; i < p.length; i += 3) { v.fromArray(p, i); fn(v); v.toArray(p, i); } };
const mean = list => list.reduce((s, p) => s.add(p), V()).divideScalar(list.length);
const cloud = p => Array.from({ length: p.length / 3 }, (_, i) => V().fromArray(p, i * 3));

// Garde les morceaux coherents : le scanner laisse des filaments et des eclats detaches.
export function clean(geometry, share = 0.02) {
  const { positions, indices } = geometry, n = positions.length / 3, root = Int32Array.from({ length: n }, (_, i) => i);
  const find = i => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  const edge = (a, b) => Math.hypot(positions[a * 3] - positions[b * 3], positions[a * 3 + 1] - positions[b * 3 + 1], positions[a * 3 + 2] - positions[b * 3 + 2]);
  const keep = [];
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = indices.subarray(t, t + 3);
    if (Math.max(edge(a, b), edge(b, c), edge(c, a)) > 0.012) continue; // aiguille
    keep.push(a, b, c);
    root[find(a)] = find(b); root[find(b)] = find(c);
  }
  const size = new Map();
  for (const v of keep) size.set(find(v), (size.get(find(v)) || 0) + 1);
  const most = Math.max(...size.values()), out = [], id = new Map(), place = [];
  for (const v of keep) {
    if (size.get(find(v)) < most * share) continue;
    if (!id.has(v)) { id.set(v, place.length / 3); place.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]); }
    out.push(id.get(v));
  }
  geometry.positions = new Float32Array(place);
  geometry.indices = new Uint32Array(out);
}

export function skinProbe(skin) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(skin.positions, 3));
  g.setIndex(new THREE.BufferAttribute(skin.indices.slice(), 1));
  const bvh = new MeshBVH(g), dirs = [[1, 0.013, 0.007], [-0.011, 0.009, 1], [0.008, -1, 0.012]].map(d => V(...d).normalize()), ray = new THREE.Ray(), hit = {};
  const inside = v => dirs.filter(d => { ray.origin.copy(v); ray.direction.copy(d); return bvh.raycast(ray, THREE.DoubleSide).length % 2 === 1; }).length >= 2;
  return { inside, closest: v => bvh.closestPointToPoint(v, {}), depth: v => { const d = bvh.closestPointToPoint(v, hit).distance; return inside(v) ? d : -d; } };
}

// Descente par coordonnees sur trois angles : assez pour quelques points.
function tune(cost, start, step = 0.25) {
  let best = start.slice(), value = cost(best);
  for (; step > 0.004; step /= 1.7) for (let moved = true; moved;) {
    moved = false;
    for (let k = 0; k < best.length; k++) for (const s of [step, -step]) {
      const next = best.slice(); next[k] += s;
      const v = cost(next);
      if (v < value - 1e-9) { best = next; value = v; moved = true; }
    }
  }
  return best;
}
const about = (q, pivot) => new THREE.Matrix4().makeTranslation(...pivot).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
const some = (list, n) => list.filter((_, i) => i % Math.max(1, Math.floor(list.length / n)) === 0);

// Doigts d'un maillage de main : lignes du poignet au bout de chaque doigt, du pouce au petit doigt.
export function fingers(geometry, wrist, count = 5) {
  const nodes = centreTree(geometry.positions, geometry.indices, wrist);
  const root = nodes.map((n, i) => [n, i]).filter(([n]) => n.parent < 0).sort((a, b) => b[0].weight - a[0].weight)[0][1];
  const line = i => { const out = []; for (; i >= 0; i = nodes[i].parent) out.unshift(nodes[i].at.clone()); return out; };
  const under = i => { while (nodes[i].parent >= 0) i = nodes[i].parent; return i; };
  const tips = nodes.flatMap((n, i) => (!n.children.length && under(i) === root ? [i] : [])).map(line).sort((a, b) => length(b) - length(a));
  // Deux bouts d'un meme doigt ne se separent qu'a la fin : un vrai doigt est libre sur au moins trois centimetres.
  const kept = [], free = (a, b) => { let i = 0; while (a[i] && b[i] && a[i].distanceTo(b[i]) < 1e-6) i++; return Math.min(length(a.slice(i)), length(b.slice(i))); };
  for (const t of tips) if (kept.length < count && kept.every(k => free(k, t) > 0.03)) kept.push(t);
  return kept;
}
const length = line => line.slice(1).reduce((s, p, i) => s + p.distanceTo(line[i]), 0);

// Penalite pour chaque point d'os a moins de quelques millimetres de la surface de la peau.
const cost = (probe, points, matrix, margin) => points.reduce((s, p) => { const m = Math.max(0, margin - probe.depth(p.clone().applyMatrix4(matrix))); return s + m * m; }, 0) / points.length * 1e4;
const euler = a => new THREE.Quaternion().setFromEuler(new THREE.Euler(...a));
const apply = (list, m) => list.forEach(g => each(g.positions, v => v.applyMatrix4(m)));
const outside = (probe, g) => { const l = some(cloud(g.positions), 1500).map(p => probe.depth(p)).filter(d => d < 0); return `${Math.round(l.length / 15)} % dehors, ${Math.round(-Math.min(0, ...l) * 1000)} mm`; };

// Ligne lissee, a pas constant.
function curve(points, n = 30) {
  let line = points;
  for (let pass = 0; pass < 6; pass++) line = line.map((p, i) => (i && i < line.length - 1 ? p.clone().multiplyScalar(2).add(line[i - 1]).add(line[i + 1]).multiplyScalar(0.25) : p));
  const total = length(line), out = [];
  for (let k = 0; k <= n; k++) {
    let left = total * k / n, i = 1;
    while (i < line.length - 1 && line[i].distanceTo(line[i - 1]) < left) left -= line[i].distanceTo(line[i++ - 1]);
    out.push(line[i - 1].clone().addScaledVector(line[i].clone().sub(line[i - 1]).normalize(), left));
  }
  return { points: out, length: total };
}
// Reperes transportes le long de la ligne, sans torsion.
// Rayon d'un doigt : droit du poignet a la base du doigt, puis le doigt lui-meme.
const ray = (wrist, line, share) => { const c = curve(line); return curve([wrist, ...c.points.slice(Math.round(30 * share))].flatMap((p, i, all) => (i === 0 ? [0, 0.2, 0.4, 0.6, 0.8].map(k => p.clone().lerp(all[1], k)) : [p]))); };
function frames(line, normal) {
  const n = line.length, out = [];
  let up = normal.clone();
  for (let i = 0; i < n; i++) {
    const along = line[Math.min(n - 1, i + 1)].clone().sub(line[Math.max(0, i - 1)]).normalize();
    up = up.addScaledVector(along, -up.dot(along)).normalize();
    out.push({ at: line[i], along, up: up.clone(), side: along.clone().cross(up) });
  }
  return out;
}

// Du pouce au petit doigt. palm : direction vers laquelle les doigts se plient.
function ordered(rays, wrist, palm, sign, at) {
  const along = mean(rays.map(r => r.points.at(-1))).sub(wrist).normalize();
  const thumb = along.clone().cross(palm).multiplyScalar(-sign).normalize();
  // Le pouce part du cote radial des la base ; les autres suivent dans l'ordre de leur racine.
  const rank = r => { const v = r.points[at].clone().sub(wrist); return Math.atan2(v.dot(thumb), v.dot(along)); };
  return { rays: [...rays].sort((a, b) => rank(b) - rank(a)), thumb, along };
}

export function poseArm(side, bones, skin, probe) {
  const sign = side === 'L' ? 1 : -1, { clavicle, scapula, humerus, forearm, hand } = bones;
  // 1. Ceinture scapulaire : la clavicule tourne sur le sternum, la scapula suit, tout le bras aussi.
  const C = cloud(clavicle.positions), joint = mean(C.filter(p => sign * p.x < Math.min(...C.map(q => sign * q.x)) + 0.012));
  const girdle = [...some(C, 120), ...some(cloud(scapula.positions), 200)];
  const ga = tune(a => cost(probe, girdle, about(euler(a), joint), 0.006) + 0.35 * (a[0] ** 2 + a[1] ** 2 + a[2] ** 2), [0, 0, 0], 0.15);
  apply([clavicle, scapula, humerus, forearm, hand], about(euler(ga), joint));

  // 2. Reperes des os.
  const H = cloud(humerus.positions), F = cloud(forearm.positions), top = Math.max(...H.map(p => p.y)), low = Math.min(...H.map(p => p.y));
  const S = mean(H.filter(p => p.y > top - 0.04)), E = mean(H.filter(p => p.y < low + 0.022)), few = some(F, 700);
  const near = cloud(hand.positions).map(p => [Math.min(...few.map(f => f.distanceTo(p))), p]).sort((a, b) => a[0] - b[0]);
  const W = mean(near.slice(0, Math.round(near.length * 0.06)).map(n => n[1]));

  // 3. Axe du bras de peau : centres des tranches perpendiculaires a la droite epaule - main.
  const arm = cloud(skin.positions).filter(p => sign * p.x > 0.17 + Math.min(0.09, Math.max(0, (0.34 - p.y) * 0.3)) && p.y > -0.17 && p.y < 0.6); // sans la hanche
  const far = arm.reduce((a, b) => (sign * b.x > sign * a.x ? b : a)), d = far.clone().sub(S).normalize(), slices = new Map();
  for (const p of arm) {
    const r = p.clone().sub(S), k = Math.round(r.dot(d) / 0.006);
    if (r.addScaledVector(d, -r.dot(d)).length() < 0.085) slices.set(k, [...(slices.get(k) || []), p]);
  }
  const middle = [...slices].sort((a, b) => a[0] - b[0]).filter(([k, l]) => k * 0.006 > 0.08 && l.length > 8).map(([, l]) => new THREE.Box3().setFromPoints(l).getCenter(V()));
  const reach = (list, from, r) => from.clone().add(list.reduce((a, b) => (Math.abs(b.distanceTo(from) - r) < Math.abs(a.distanceTo(from) - r) ? b : a)).clone().sub(from).setLength(r));
  const upper = S.distanceTo(E), lower = E.distanceTo(W);

  // 4. Humerus.
  // Le scanner a les bras replies sur le ventre : l'humerus y est tourne vers l'interieur. Il revient a l'epaule, jusqu'a ce que
  // le pli du coude regarde en avant comme la paume (position anatomique) ; la forme de l'os ne change pas.
  const down = reach(middle, S, upper).sub(S).normalize(), across = (v, n) => v.clone().addScaledVector(n, -v.dot(n)).normalize();
  const swing = new THREE.Quaternion().setFromUnitVectors(E.clone().sub(S).normalize(), down), h0 = some(H, 160);
  const crease = across(W.clone().sub(E).applyQuaternion(swing), down), ahead = across(V(0, 0, 1), down);
  const roll = Math.atan2(crease.clone().cross(ahead).dot(down), crease.dot(ahead));
  swing.premultiply(new THREE.Quaternion().setFromAxisAngle(down, roll));
  const hm = a => about(euler(a).multiply(swing), S), ha = tune(a => cost(probe, h0, hm(a), 0.008) + 0.6 * (a[0] ** 2 + a[1] ** 2 + a[2] ** 2), [0, 0, 0]);
  let E2 = E.clone().applyMatrix4(hm(ha));
  const W2 = reach(middle.filter(p => p.distanceTo(S) > upper), E2, lower);

  // 5. Mains : doigts de la peau et doigts des os.
  const palmSkin = { positions: [], indices: [] }, id = new Map(), out = W2.clone().sub(E2).normalize(), q = V();
  for (let t = 0; t < skin.indices.length; t += 3) {
    const tri = [...skin.indices.subarray(t, t + 3)];
    if (!tri.every(v => { q.fromArray(skin.positions, v * 3); return sign * q.x > 0.2 && q.sub(W2).dot(out) > -0.004; })) continue;
    for (const v of tri) { if (!id.has(v)) { id.set(v, id.size); palmSkin.positions.push(...skin.positions.subarray(v * 3, v * 3 + 3)); } palmSkin.indices.push(id.get(v)); }
  }
  palmSkin.positions = new Float32Array(palmSkin.positions);
  const skinRays = fingers(palmSkin, W2).map(l => ray(W2, l, 1 - 0.04 / length(l))), boneRays = fingers(hand, W).map(l => ray(W, l, 0.5));
  if (skinRays.length !== 5 || boneRays.length !== 5) throw new Error(`Main ${side} : ${skinRays.length} et ${boneRays.length} doigts trouves`);
  // Les doigts du scanner sont plies : leur courbure montre la paume. Bras de la peau : paume en avant.
  const bend = mean(boneRays.map(r => { const [a, b, c] = [r.points[8], r.points[18], r.points[30]]; return c.clone().sub(b).normalize().sub(b.clone().sub(a).normalize()); })).normalize();
  const mine = ordered(boneRays, W, bend, sign, 14), goal = ordered(skinRays, W2, V(0, 0, 1), sign, 26);

  // 6. Avant-bras : a l'aplomb du coude en haut, tourne avec la main en bas (torsion progressive, comme une supination).
  const axis = W.clone().sub(E).normalize();
  const arrange = a => {
    const matrix = hm(a), elbow = E.clone().applyMatrix4(matrix), to = W2.clone().sub(elbow).normalize();
    const follow = new THREE.Quaternion().setFromRotationMatrix(matrix), first = new THREE.Quaternion().setFromUnitVectors(axis.clone().applyQuaternion(follow), to).multiply(follow);
    const flat = v => v.addScaledVector(to, -v.dot(to)).normalize(), now = flat(mine.thumb.clone().applyQuaternion(first)), then = flat(goal.thumb.clone());
    const twist = Math.atan2(now.clone().cross(then).dot(to), now.dot(then));
    return { matrix, elbow, twist, move: v => {
      const r = v.clone().sub(E), s = Math.min(1, Math.max(0, r.dot(axis) / lower));
      return r.applyQuaternion(first).applyAxisAngle(to, twist * s * s * (3 - 2 * s)).add(elbow);
    } };
  };
  // Epaule et coude sont regles ensemble : l'humerus ET l'avant-bras doivent tenir dans le bras. Seules des rotations sont permises.
  const f0 = some(F, 260), still = new THREE.Matrix4();
  const both = tune(a => { const p = arrange(a); return cost(probe, h0, p.matrix, 0.008) + 2 * cost(probe, f0.map(p.move), still, 0.005) + 0.3 * (a[0] ** 2 + a[1] ** 2 + a[2] ** 2); }, ha, 0.12);
  const { matrix: HM, elbow, twist, move } = arrange(both);
  E2 = elbow;
  apply([humerus], HM);
  each(forearm.positions, v => v.copy(move(v)));

  // 7. Main : chaque point suit les lignes des doigts voisins, de la pose pliee a la pose ouverte.
  const palmUp = V(0, 0, 1), maps = mine.rays.map((ray, k) => {
    const from = frames(ray.points, bend.clone()), to = goal.rays[k], ratio = Math.min(1.12, Math.max(0.8, (to.length - 0.007) / ray.length));
    const target = frames(to.points, palmUp);
    const at = s => { const x = Math.min(29.999, Math.max(0, s / to.length * 30)), i = Math.floor(x), f = x - i, a = target[i], b = target[i + 1]; return { at: a.at.clone().lerp(b.at, f), along: a.along.clone().lerp(b.along, f).normalize(), up: a.up.clone().lerp(b.up, f).normalize(), side: a.side.clone().lerp(b.side, f).normalize() }; };
    return v => {
      let best = 0, gap = Infinity;
      from.forEach((f, i) => { const g = f.at.distanceTo(v); if (g < gap) { gap = g; best = i; } });
      const f = from[best], r = v.clone().sub(f.at), goalFrame = at((best / 30 * ray.length + r.dot(f.along)) * ratio);
      return { gap, to: goalFrame.at.addScaledVector(goalFrame.up, r.dot(f.up)).addScaledVector(goalFrame.side, r.dot(f.side)) };
    };
  });
  each(hand.positions, v => {
    const all = maps.map(m => m(v)), sum = V();
    let total = 0;
    for (const { gap, to } of all) { const w = 1 / (gap ** 5 + 1e-13); sum.addScaledVector(to, w); total += w; }
    v.copy(sum.divideScalar(total));
  });
  console.log(`bras ${side} : humerus tourne de ${(roll * 57.3).toFixed(0)}°, avant-bras tordu de ${(twist * 57.3).toFixed(0)}°, ceinture ${ga.map(a => (a * 57.3).toFixed(0)).join('/')}° ; clavicule ${outside(probe, clavicle)} ; scapula ${outside(probe, scapula)} ; humerus ${outside(probe, humerus)} ; avant-bras ${outside(probe, forearm)} ; main ${outside(probe, hand)}`);
  return { shoulder: S, elbow: E2, wrist: W2, fingers: goal.rays.map(r => r.points) };
}

// Pied : il pend dans le scanner, il est a plat dans la peau. Rotation a la cheville.
export function poseFoot(side, foot, probe, tibia) {
  const T = cloud(tibia.positions), low = Math.min(...T.map(p => p.y)), ankle = mean(T.filter(p => p.y < low + 0.02)), P = cloud(foot.positions);
  const up = Math.max(...P.map(p => p.y)), hinge = mean(P.filter(p => p.y > up - 0.018)), few = some(P, 260);
  const move = a => new THREE.Matrix4().makeTranslation(...ankle.clone().sub(hinge).add(V(a[3] * 0.05, a[4] * 0.05 - 0.004, a[5] * 0.05))).multiply(about(euler(a.slice(0, 3)), hinge));
  const best = [-0.3, -0.8, -1.2].flatMap(x => [-0.4, 0, 0.4].map(y => tune(a => cost(probe, few, move(a), 0.006) + 0.15 * (a[3] ** 2 + a[4] ** 2 + a[5] ** 2), [x, y, 0, 0, 0, 0])))
    .sort((a, b) => cost(probe, few, move(a), 0.006) - cost(probe, few, move(b), 0.006))[0];
  apply([foot], move(best));
  console.log(`pied ${side} : ${best.map(a => a.toFixed(2)).join(' ')} ; ${outside(probe, foot)}`);
}
