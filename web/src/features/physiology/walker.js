// Le corps entier en mouvement : vingt et un segments osseux, et toutes les pieces qui les suivent. Le calcul se fait sur la
// carte graphique (os de three.js) : ni les maillages, ni les mesures ne changent, et l'arret rend le corps tel quel.
// ILLUSTRATIF : pas de ligaments, de glissement ni de force ; un muscle suit les os dont il est proche, il ne les tire pas.
import * as THREE from 'three';
import { measure } from './rig.js';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const NAMES = ['pelvis', 'lombes', 'thorax', 'cou', 'tete', ...['right', 'left'].flatMap(s => ['cuisse', 'jambe', 'pied', 'orteils', 'bras', 'avantbras', 'main', 'doigts'].map(n => `${s} ${n}`))];
export const SEGMENT = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const PARENT = { lombes: 'pelvis', thorax: 'lombes', cou: 'thorax', tete: 'cou', cuisse: 'pelvis', jambe: 'cuisse', pied: 'jambe', orteils: 'pied', bras: 'thorax', avantbras: 'bras', main: 'avantbras', doigts: 'main' };
const parentOf = n => { const [side, name] = n.includes(' ') ? n.split(' ') : ['', n], p = PARENT[name]; return p === undefined ? -1 : SEGMENT[side && !['pelvis', 'thorax'].includes(p) ? `${side} ${p}` : p]; };
const PARENTS = NAMES.map(parentOf);

// Os (et pieces dures) : un seul segment.
export function rigid(en) {
  const side = /\bright\b/.test(en) ? 'right' : /\bleft\b/.test(en) ? 'left' : '', at = n => SEGMENT[side ? `${side} ${n}` : n];
  if (/(cervical|thoracic|lumbar) vertebra$/.test(en) && /disk/.test(en) === false || /^intervertebral disk of/.test(en)) return /lumbar/.test(en) ? SEGMENT.lombes : /thoracic/.test(en) ? SEGMENT.thorax : SEGMENT.cou;
  if (/^axis$|hyoid bone|thyroid cartilage|cricoid|arytenoid/.test(en)) return SEGMENT.cou;
  if (/hip bone$|^sacrum$|coccyx|inguinal ligament/.test(en)) return SEGMENT.pelvis;
  if (/\brib\b|costal cartilage|manubrium|sternum$|xiphoid|clavicle$|scapula$/.test(en) && !/levator|intercost/.test(en)) return SEGMENT.thorax;
  if (!side) return null;
  if (/femur$|patella$/.test(en)) return at('cuisse');
  if (/ (tibia|fibula)$/.test(en)) return at('jambe');
  if (/phalanx .*\btoe$|sesamoid/.test(en)) return at('orteils');
  if (/calcaneus$|talus$|navicular bone|metatarsal|cuneiform|cuboid|plantar ligament/.test(en)) return at('pied');
  if (/humerus$/.test(en)) return at('bras');
  if (/ (radius|ulna)$/.test(en)) return at('avantbras');
  if (/phalanx .*finger$/.test(en)) return at('doigts');
  if (/metacarpal|scaphoid$|lunate$|triquetral$|pisiform$|trapezi(um|oid)$|trapezoid$|capitate$|hamate$|phalanx .*thumb$/.test(en)) return at('main');
  return null;
}
const HEAD = /bone$|ethmoid|vomer|mandible|maxilla|concha|tooth|gingiva|nasal|atlas|zygomatic/;

function joints(viewer, parts) {
  const { points, centre, end } = measure(viewer, parts), mean = list => list.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(list.length);
  const at = {};
  at.pelvis = centre('sacrum');
  at.lombes = centre('intervertebral disk of fifth lumbar vertebra');
  at.thorax = centre('intervertebral disk of twelfth thoracic vertebra');
  at.cou = centre('intervertebral disk of seventh cervical vertebra');
  at.tete = centre('atlas');
  const tips = {};
  for (const side of ['right', 'left']) {
    const sign = side === 'right' ? 1 : -1, bone = n => `${side} ${n}`;
    // Tetes du femur et de l'humerus : le haut et le cote interne de l'os.
    const ball = en => { const all = points(en), top = Math.max(...all.map(p => p.y)), high = all.filter(p => p.y > top - 0.06), inner = Math.max(...high.map(p => p.x * sign)); return mean(high.filter(p => p.x * sign > inner - 0.04)); };
    const low = (en, h) => { const all = points(en), min = Math.min(...all.map(p => p.y)); return mean(all.filter(p => p.y < min + h)); };
    at[bone('cuisse')] = ball(bone('femur'));
    at[bone('jambe')] = low(bone('femur'), 0.035);
    at[bone('pied')] = low(bone('tibia'), 0.006).add(low(bone('fibula'), 0.006)).multiplyScalar(0.5);
    const heads = [`${side} first metatarsal bone`, `${side} third metatarsal bone`, `${side} fifth metatarsal bone`].map(en => end(en, centre(en).add(new THREE.Vector3(0, -0.05, 0.3)), 0.1));
    at[bone('orteils')] = mean(heads);
    at[bone('bras')] = ball(bone('humerus'));
    at[bone('avantbras')] = low(bone('humerus'), 0.03);
    at[bone('main')] = centre(bone('lunate'));
    tips[bone('orteils')] = centre(`distal phalanx of ${side} second toe`);
    at[bone('doigts')] = end(`${side} third metacarpal bone`, centre(`proximal phalanx of ${side} middle finger`));
    tips[bone('doigts')] = centre(`distal phalanx of ${side} middle finger`);
  }
  return { at, tips, points };
}

const quick = new THREE.Vector3();
function toSegment(x, y, z, a, b) {
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * ux + (y - a.y) * uy + (z - a.z) * uz) / (ux * ux + uy * uy + uz * uz)));
  return Math.hypot(a.x + ux * t - x, a.y + uy * t - y, a.z + uz * t - z);
}

// Repartition : quels os chaque point suit, et pour quelle part (quatre au plus). Gardee d'une fois a l'autre.
// Deux demandes en meme temps partagent le meme calcul.
export const bindBody = (viewer, parts, frame) => (viewer.binding ||= bind(viewer, parts, frame || joints(viewer, parts)).catch(error => { viewer.binding = null; throw error; }));
async function bind(viewer, parts, { at, tips }) {
  const clouds = NAMES.map(() => []), pieces = viewer.parts.map((item, i) => {
    const { en, layer } = parts[i];
    // Seuls les os et les muscles bougent : le reste est masque pendant le mouvement.
    if (!item || (layer !== 1 && layer !== 2)) return null;
    let seg = layer === 2 ? rigid(en) : null;
    if (seg === null && layer === 2 && !/tendon|linea alba/.test(en) && HEAD.test(en)) seg = SEGMENT.tete;
    if (seg !== null) { const a = item.mesh.geometry.attributes.position.array, step = Math.max(1, Math.floor(a.length / 3 / (/vertebra|rib|phalanx|tooth/.test(en) ? 12 : 36))); for (let v = 0; v < a.length / 3; v += step) clouds[seg].push(a[v * 3], a[v * 3 + 1], a[v * 3 + 2]); }
    return { item, seg, en };
  });
  // Membres : distance a l'axe de l'os. Bassin, thorax, tete : distance a un nuage de points de leurs os.
  const line = NAMES.map((n, i) => { if (!n.includes(' ')) return null; const next = NAMES.findIndex((m, k) => PARENTS[k] === i); return [at[n], next >= 0 ? at[NAMES[next]] : tips[n]]; });
  const RADIUS = { cuisse: 0.013, jambe: 0.013, pied: 0.02, orteils: 0.008, bras: 0.01, avantbras: 0.014, main: 0.012, doigts: 0.006 };
  const thin = clouds.map((c, s) => { if (line[s]) return null; const n = c.length / 3, step = Math.max(1, Math.floor(n / 90)), out = []; for (let v = 0; v < n; v += step) out.push(c[v * 3], c[v * 3 + 1], c[v * 3 + 2]); return Float32Array.from(out); });
  const far = (s, x, y, z) => {
    if (line[s]) return Math.max(0.002, toSegment(x, y, z, ...line[s]) - RADIUS[NAMES[s].split(' ')[1]]);
    let best = 9; const c = thin[s];
    for (let i = 0; i < c.length; i += 3) { const d = (c[i] - x) ** 2 + (c[i + 1] - y) ** 2 + (c[i + 2] - z) ** 2; if (d < best) best = d; }
    return Math.max(0.002, Math.sqrt(best));
  };
  const near = (s, x, y, z) => { let best = 9; const c = clouds[s]; for (let i = 0; i < c.length; i += 3) { const d = (c[i] - x) ** 2 + (c[i + 1] - y) ** 2 + (c[i + 2] - z) ** 2; if (d < best) best = d; } return Math.sqrt(best); };
  let since = performance.now();
  const began = since;
  for (const piece of pieces) {
    if (!piece) continue;
    const { item, seg } = piece, { geometry } = item.mesh, a = geometry.attributes.position.array, n = a.length / 3;
    const index = new Uint8Array(n * 4), weight = new Uint8Array(n * 4);
    if (seg !== null) for (let v = 0; v < n; v++) { index[v * 4] = seg; weight[v * 4] = 255; }
    else {
      // Os que la piece touche presque : elle ne peut suivre qu'eux, et seulement s'ils se tiennent.
      const least = NAMES.map(() => 9), share = NAMES.map(() => 0), step = Math.max(1, Math.floor(n / 24));
      for (let v = 0; v < n; v += step) { let best = 0, d0 = 9; for (let s = 0; s < NAMES.length; s++) { const d = near(s, a[v * 3], a[v * 3 + 1], a[v * 3 + 2]); if (d < least[s]) least[s] = d; if (d < d0) { d0 = d; best = s; } } share[best]++; }
      // Un muscle du tronc peut froler l'avant-bras ou la main qui pend a cote : il ne les suit pas.
      const main = /(biceps|triceps) brachii$|brachialis$/.test(piece.en) ? SEGMENT[`${/right/.test(piece.en) ? 'right' : 'left'} bras`] : share.indexOf(Math.max(...share)), keep = new Set([main]), limb = NAMES[main].split(' '), arm = /bras|main|doigts/.test(limb[1] || '');
      for (const [s, n] of NAMES.entries()) if (/avantbras|main|doigts/.test(n) && !(arm && n.startsWith(limb[0]))) least[s] = 9;
      for (let pass = 0; pass < 3; pass++) for (let s = 0; s < NAMES.length; s++) if (!keep.has(s) && least[s] < 0.022 && [...keep].some(k => PARENTS[k] === s || PARENTS[s] === k)) keep.add(s);
      // Les muscles larges du tronc tiennent au bassin et a la colonne, meme loin des os ; seul le haut du bras les entraine.
      const trunk = main < 3;
      if (trunk && main > 0) { keep.add(SEGMENT.lombes); keep.add(SEGMENT.pelvis); keep.add(SEGMENT.thorax); }
      const own = [...keep], short = own.map(s => (trunk && / bras$/.test(NAMES[s]) ? [line[s][0], line[s][0].clone().lerp(line[s][1], 0.35)] : null)), d = own.map(() => 0);
      for (let v = 0; v < n; v++) {
        const x = a[v * 3], y = a[v * 3 + 1], z = a[v * 3 + 2];
        let sum = 0;
        for (let k = 0; k < own.length; k++) { const f = short[k] ? toSegment(x, y, z, ...short[k]) + 0.01 : far(own[k], x, y, z); sum += d[k] = 1 / (f * f * f * f); }
        const order = own.map((_, k) => k).sort((p, q) => d[q] - d[p]).slice(0, 4), total = order.reduce((t, k) => t + d[k], 0) || sum;
        let left = 255;
        order.forEach((k, r) => { const w = r === order.length - 1 ? 0 : Math.round(d[k] / total * 255); index[v * 4 + r] = own[k]; weight[v * 4 + r] = w; left -= w; });
        weight[v * 4 + order.length - 1] += Math.max(0, left);
      }
    }
    const marks = { skinIndex: new THREE.Uint8BufferAttribute(index, 4), skinWeight: new THREE.Uint8BufferAttribute(weight, 4, true) };
    for (const g of [geometry, ...(item.low || [])]) if (g) for (const [name, value] of Object.entries(marks)) g.setAttribute(name, value);
    if (performance.now() - since > 14) { await new Promise(done => setTimeout(done, 0)); since = performance.now(); }
  }
  viewer.bound = Math.round(performance.now() - began);
}

export async function createWalker(viewer, parts) {
  const frame = joints(viewer, parts);
  await bindBody(viewer, parts, frame);
  const { at, points } = frame, bones = NAMES.map(() => new THREE.Bone()), identity = NAMES.map(() => new THREE.Matrix4());
  const skeleton = new THREE.Skeleton(bones, identity), base = new THREE.Matrix4(), step = new THREE.Matrix4();
  // Points d'appui sous chaque pied : talon, tetes des metatarsiens, bout des orteils.
  const soles = ['right', 'left'].flatMap(side => [[`${side} calcaneus`, 'pied'], [`${side} first metatarsal bone`, 'pied'], [`${side} fifth metatarsal bone`, 'pied'], [`distal phalanx of ${side} big toe`, 'orteils'], [`distal phalanx of ${side} third toe`, 'orteils']].flatMap(([en, seg]) => {
    let list; try { list = points(en); } catch { return []; }
    const low = Math.min(...list.map(p => p.y)); return list.filter(p => p.y < low + 0.004).slice(0, 6).map(p => ({ p, s: SEGMENT[`${side} ${seg}`], side }));
  }));
  const ground = Math.min(...soles.map(s => s.p.y));
  // Pied impose : la hanche et le genou sont deduits (triangle cuisse, jambe, distance hanche-cheville), dans le plan de profil.
  const angle = (a, b) => Math.atan2(b.z - a.z, a.y - b.y), span = (a, b) => Math.hypot(b.y - a.y, b.z - a.z), hipAt = new THREE.Vector3();
  const limb = Object.fromEntries(['right', 'left'].map(side => { const h = at[`${side} cuisse`], k = at[`${side} jambe`], a = at[`${side} pied`]; return [side, { l1: span(h, k), l2: span(k, a), a1: angle(h, k), a2: angle(k, a) }]; }));
  function reach(side, [y, z], pitch) {
    const { l1, l2, a1, a2 } = limb[side], h = hipAt.copy(at[`${side} cuisse`]).applyMatrix4(bones[0].matrixWorld), dy = y - h.y, dz = z - h.z;
    const d = Math.min(l1 + l2 - 0.0015, Math.hypot(dy, dz)), toward = Math.atan2(dz, -dy), arc = (p, q, r) => Math.acos(Math.min(1, Math.max(-1, (p * p + r * r - q * q) / (2 * p * r))));
    const hip = toward + arc(l1, l2, d) - a1, knee = hip + a1 - toward + arc(l2, l1, d) + a2 - a1;
    return { hip, knee, ankle: knee - hip - pitch };
  }
  const turn = (i, ...turns) => {
    const pivot = at[NAMES[i]], m = bones[i].matrixWorld;
    if (PARENTS[i] < 0) m.copy(base); else m.copy(bones[PARENTS[i]].matrixWorld);
    m.multiply(step.makeTranslation(pivot.x, pivot.y, pivot.z));
    for (const [axis, angle] of turns) if (angle) m.multiply(step.makeRotationAxis(axis, angle));
    m.multiply(step.makeTranslation(-pivot.x, -pivot.y, -pivot.z));
  };
  const place = (pose, x, y, z) => {
    base.makeTranslation(x, y, z);
    const { pelvis, trunk, head = 0 } = pose;
    turn(0, [Y, pelvis.turn], [Z, pelvis.list], [X, pelvis.tilt]);
    turn(1, [Y, trunk.turn / 2], [Z, trunk.list / 2], [X, trunk.tilt / 2]);
    turn(2, [Y, trunk.turn / 2], [Z, trunk.list / 2], [X, trunk.tilt / 2]);
    // Le regard reste devant : le cou compense le tronc.
    const lean = pelvis.tilt + trunk.tilt, yaw = pelvis.turn + trunk.turn;
    turn(3, [X, -lean * 0.4 + head / 2], [Y, -yaw / 2]);
    turn(4, [X, -lean * 0.4 + head / 2], [Y, -yaw / 2]);
    for (const side of ['right', 'left']) {
      const s = pose[side].target ? { ...pose[side], ...reach(side, pose[side].target, pose[side].pitch) } : pose[side], sign = side === 'right' ? 1 : -1, seg = n => SEGMENT[`${side} ${n}`];
      turn(seg('cuisse'), [X, -s.hip - pelvis.tilt], [Z, -pelvis.list]);
      turn(seg('jambe'), [X, s.knee]);
      turn(seg('pied'), [X, -s.ankle]);
      turn(seg('orteils'), [X, -s.toes]);
      // Le bras se rapproche du corps et la paume se tourne vers la cuisse : le modele est en position anatomique.
      turn(seg('bras'), [X, -s.shoulder - lean], [Z, sign * (s.close ?? 0.1)], [Y, -sign * (s.roll ?? 0.55)]);
      turn(seg('avantbras'), [X, -s.elbow]);
      turn(seg('main'), [Y, -sign * (s.palm ?? 0.45)]);
      turn(seg('doigts'), [X, -(s.curl ?? 0.45)]);
    }
  };
  const lowest = () => { let best = null; for (const { p, s, side } of soles) { quick.copy(p).applyMatrix4(bones[s].matrixWorld); if (!best || quick.y < best.y) best = { y: quick.y, z: quick.z, side }; } return best; };
  const items = viewer.parts.filter(item => item?.mesh.geometry.attributes.skinIndex);
  for (const { mesh } of items) Object.assign(mesh, { isSkinnedMesh: true, skeleton, bindMatrix: identity[0], bindMatrixInverse: identity[0], frustumCulled: false });
  return {
    ground, at,
    ref: { ankle: [at['right pied'].y, at['right pied'].z], ball: [at['right orteils'].y, at['right orteils'].z] },
    // Pose posee au sol ; rise : hauteur imposee (sinon le pied le plus bas touche le sol). Renvoie l'appui.
    set(pose, rise, z = 0) {
      if (pose.root) { place(pose, 0, ...pose.root); viewer.invalidate(); return null; }
      place(pose, 0, 0, 0);
      const foot = lowest(), y = rise ?? ground - foot.y;
      place(pose, 0, y, z);
      viewer.invalidate();
      return { ...foot, rise: y };
    },
    // Hauteur du bassin pour que la pose touche le sol, sans rien dessiner.
    rest(pose) { place(pose, 0, 0, 0); return ground - lowest().y; },
    // Ou se trouve, une fois le corps en mouvement, un point du corps au repos.
    follow: (point, segment, out = new THREE.Vector3()) => out.copy(point).applyMatrix4(bones[segment].matrixWorld),
    release() {
      // Une animation lancee entre-temps a pu prendre la suite : on ne lui retire rien.
      items.forEach(({ mesh }) => { if (mesh.skeleton !== skeleton) return; mesh.isSkinnedMesh = undefined; delete mesh.isSkinnedMesh; mesh.skeleton = undefined; mesh.frustumCulled = true; });
      skeleton.dispose();
      viewer.invalidate();
    },
  };
}
