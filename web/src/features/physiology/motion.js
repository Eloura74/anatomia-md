// Mouvements articulaires ILLUSTRATIFS. Les os en aval tournent autour d'un axe mesure sur le modele ; les muscles
// qui croisent l'articulation se raccourcissent (et s'epaississent, a volume constant) ou se plient autour d'elle.
// Rien n'est simule : ni ligaments, ni glissement des surfaces, ni force ; les amplitudes sont choisies pour la lecture.
import * as THREE from 'three';
import { ARM, createRig } from './rig.js';

const smooth = (from, to, x) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t); };
const named = re => part => re.test(part.en);

// mode : 'chord' (muscle du cote qui se ferme : il reste tendu entre ses deux attaches), 'wrap' (il se plie autour de
// l'articulation), 'calf' (chaine du mollet : elle suit le talon). band : hauteurs, au-dessus puis au-dessous du pivot,
// entre lesquelles un muscle "wrap" passe de l'os fixe a l'os mobile ; end : part de sa longueur, pres de l'attache
// mobile, a partir de laquelle un muscle "chord" tourne avec l'os. 'skin' : chaque point suit l'os dont il est le plus
// proche, fixe ou mobile, avec un passage progressif (muscles larges ou courts, attaches multiples).
const HAND = /^right (scaphoid|lunate|triquetral|pisiform|trapezium|trapezoid|capitate|hamate)$|metacarpal bone$|phalanx of right (thumb|.* finger)$/;
const skin = (re, role) => ({ re, mode: 'skin', role });
const rig = (re, role) => ({ re, mode: 'rig', role });
export const JOINTS = {
  coude: {
    axis: ['right humerus', 0.03],
    bones: (part, center, pivot) => center.x < -0.16 && center.y < pivot.y && part.en !== 'right humerus',
    view: [-1, 0.06, 0.55],
    frame: /^right (humerus|radius|ulna)$|metacarpal/,
    phases: { flexion: [0, -2.1], extension: [-2.1, 0] },
    flexing: 'flexion',
    muscles: [
      { re: /^(long|short) head of right biceps brachii$/, mode: 'chord', role: 'flexor' },
      { re: /^right brachialis$/, mode: 'chord', role: 'flexor' },
      { re: /^right brachioradialis$/, mode: 'wrap', role: 'flexor', band: [0.06, 0.05] },
      { re: /^(long|lateral|medial) head of right triceps brachii$/, mode: 'wrap', role: 'extensor', band: [0.022, 0.004] },
      { re: /^right anconeus$/, mode: 'wrap', role: 'extensor', band: [0.018, 0.008] },
    ],
  },
  genou: {
    axis: ['right femur', 0.035],
    bones: (part, center, pivot) => center.x < 0 && center.y < pivot.y && !/^right femur$|patella|tendon/.test(part.en),
    patella: /^right patella$/,
    view: [-1, 0.05, 0.12],
    frame: /^right (femur|tibia|fibula|calcaneus)$/,
    phases: { flexion: [0, 1.85], extension: [1.85, 0] },
    flexing: 'flexion',
    muscles: [
      { re: /^(long|short) head of right biceps femoris$|^right semi(tendinosus|membranosus)$/, mode: 'chord', role: 'flexor' },
      { re: /^right (sartorius|gracilis)$/, mode: 'chord', role: 'flexor' },
      { re: /^right popliteus$/, mode: 'wrap', role: 'flexor', band: [0.015, 0.02] },
      { re: /^(medial|lateral) head of right gastrocnemius$/, mode: 'wrap', role: 'flexor', band: [0.025, 0.03] },
      { re: /^right calcaneal tendon$/, mode: 'wrap', role: 'none', band: [0.025, 0.03] },
      { re: /^right soleus$/, mode: 'wrap', role: 'none', band: [0.02, 0.02] },
      { re: /^right rectus femoris$|^right vastus (lateralis|medialis|intermedius)$/, mode: 'wrap', role: 'extensor', band: [0.03, 0.03] },
    ],
  },
  cheville: {
    axis: 'malleoli',
    bones: (part, center) => center.x < 0 && center.y < 0.075 && !/tendon|tibia|fibula/.test(part.en),
    view: [-1, 0.08, 0.2],
    frame: /^right (tibia|fibula|calcaneus)$|metatarsal/,
    heel: 'right calcaneus',
    phases: { plantaire: [-0.32, 0.62], dorsale: [0.62, -0.32] },
    flexing: 'plantaire',
    muscles: [
      { re: /^(medial|lateral) head of right gastrocnemius$|^right soleus$/, mode: 'calf', role: 'flexor' },
      { re: /^right calcaneal tendon$/, mode: 'calf', role: 'none' },
      { re: /^right tibialis anterior$/, mode: 'wrap', role: 'extensor', band: [0.06, -0.004] },
    ],
  },
  epaule: {
    chain: true,
    view: [-0.3, 0.08, 1],
    frame: /^right (humerus|scapula|clavicle|radius)$|^left clavicle$/,
    space: [[-0.28, 0, 0], [0, 0.25, 0]],
    phases: { abduction: [[0], [-2]], adduction: [[-2], [0]] },
    muscles: [
      rig(/^right supraspinatus$|^(clavicular|acromial|spinal) part of right deltoid$|^right serratus anterior$|^(descending|ascending) part of right trapezius$/, 'flexor'),
      rig(/^right (latissimus dorsi|teres major)$|^(sternocostal|abdominal) part of right pectoralis major$/, 'extensor'),
    ],
  },
  main: {
    chain: true,
    view: [-0.5, 0.05, 1],
    frame: /^right .*metacarpal bone$|phalanx of right (thumb|.* finger)$/,
    phases: { flexion: [[-0.1], [1]], extension: [[1], [-0.1]] },
    muscles: [
      rig(/^(humeroulnar|radial) head of right flexor digitorum superficialis$|^right flexor (digitorum profundus|pollicis longus)$/, 'flexor'),
      rig(/^right extensor (digitorum|digiti minimi|indicis|pollicis longus|pollicis brevis)$/, 'extensor'),
    ],
  },
  cou: {
    chain: true,
    view: [-1, 0.05, 0.75],
    frame: /cervical vertebra$|^mandible$|^occipital bone$|^frontal bone$|clavicle$/,
    space: [[0, 0, -0.03], [0, 0.02, 0.08]],
    phases: { flexion: [[0, -1.05], [0.75, 0]], extension: [[0.75, 0], [-0.6, 0]], rotation: [[-0.6, 0], [0, -1.05]] },
    // Selon la phase, le meme muscle agit ou s'oppose.
    acting: {
      flexion: [/sternocleidomastoid$|longus capitis$/, /splenius capitis$|semispinalis capitis$/],
      extension: [/splenius capitis$|semispinalis capitis$/, /sternocleidomastoid$|longus capitis$/],
      rotation: [/^left sternocleidomastoid$|^right splenius capitis$/, /^right sternocleidomastoid$|^left splenius capitis$/],
    },
    muscles: [
      rig(/^(left|right) (sternocleidomastoid|longus capitis)$/, 'flexor'),
      rig(/^(left|right) (splenius|semispinalis) capitis$/, 'extensor'),
    ],
  },
  tronc: {
    chain: true,
    hide: ARM,
    view: [-1, 0.06, 0.6],
    frame: /lumbar vertebra$|\brib$|hip bone$|^sacrum$/,
    space: [[-0.1, 0, 0], [0, 0.2, 0.4]],
    phases: { flexion: [[0, 0.5], [0.95, 0]], extension: [[0.95, 0], [-0.4, 0]], inclinaison: [[-0.4, 0], [0, 0.5]] },
    acting: {
      flexion: [/rectus abdominis$|external oblique$/, /iliocostalis|longissimus/],
      extension: [/iliocostalis|longissimus/, /rectus abdominis$|external oblique$/],
      inclinaison: [/^right (external oblique|iliocostalis.*|longissimus.*|quadratus lumborum)$/, /^left (external oblique|iliocostalis.*|longissimus.*|quadratus lumborum)$/],
    },
    muscles: [
      rig(/^(left|right) (rectus abdominis|external oblique)$/, 'flexor'),
      rig(/^(left|right) (iliocostalis (lumborum|thoracis)|longissimus thoracis)$/, 'extensor'),
      rig(/^(left|right) quadratus lumborum$|^linea alba$/, 'none'),
    ],
  },
  avantbras: {
    axis: 'forearm',
    bones: part => (HAND.test(part.en) && /right/.test(part.en)) || part.en === 'right radius',
    fixed: /^right (humerus|ulna|scapula)$/,
    view: [-0.35, 0.05, 1],
    frame: /^right (radius|ulna)$|metacarpal bone$/,
    phases: { pronation: [0, 2.5], supination: [2.5, 0] },
    flexing: 'pronation',
    muscles: [
      skin(/^(humeral|ulnar) head of right pronator teres$|^right pronator quadratus$/, 'flexor'),
      skin(/^right supinator$|^(long|short) head of right biceps brachii$/, 'extensor'),
    ],
  },
  poignet: {
    axis: 'wrist',
    bones: part => HAND.test(part.en) && /right/.test(part.en),
    fixed: /^right (humerus|radius|ulna)$/,
    view: [-1, 0.05, 0.25],
    frame: /^right (radius|ulna)$|metacarpal bone$/,
    phases: { flexion: [0.8, -1.05], extension: [-1.05, 0.8] },
    flexing: 'flexion',
    muscles: [
      skin(/^right (flexor carpi radialis|palmaris longus)$|^(humeral|ulnar) head of right flexor carpi ulnaris$/, 'flexor'),
      skin(/^right extensor carpi radialis (longus|brevis)$|^(humeral|ulnar) head of right extensor carpi ulnaris$/, 'extensor'),
    ],
  },
  hanche: {
    axis: 'femoral head',
    bones: (part, center) => /^right (femur|patella|tibia|fibula|calcaneal tendon)$/.test(part.en)
      || (center.y < 0.09 && center.x < 0 && !/left/.test(part.en)),
    fixed: /^right hip bone$|^sacrum$|lumbar vertebra$|twelfth thoracic vertebra$/,
    view: [-1, 0.05, 0.3],
    frame: /^right (hip bone|femur|tibia)$/,
    phases: { flexion: [0, -1.2], extension: [-1.2, 0] },
    flexing: 'flexion',
    muscles: [
      skin(/^right (psoas major|iliacus|rectus femoris|sartorius)$/, 'flexor'),
      skin(/^right (gluteus maximus|semitendinosus|semimembranosus)$|^long head of right biceps femoris$/, 'extensor'),
    ],
  },
};

export const muscleOf = (joint, part) => JOINTS[joint].muscles.find(m => m.re.test(part.en));
export const jointsOf = en => Object.keys(JOINTS).filter(id => JOINTS[id].muscles.some(m => m.role !== 'none' && m.re.test(en)));

// Centre et direction horizontale principale d'un nuage de points.
function spread2d(points) {
  const center = points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(points.length);
  let xx = 0, xz = 0, zz = 0;
  for (const p of points) { const x = p.x - center.x, z = p.z - center.z; xx += x * x; xz += x * z; zz += z * z; }
  const angle = 0.5 * Math.atan2(2 * xz, xx - zz);
  return { center, direction: new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)) };
}

function points(positions) {
  const out = [];
  for (let i = 0; i < positions.length; i += 3) out.push(new THREE.Vector3(positions[i], positions[i + 1], positions[i + 2]));
  return out;
}
const lowest = (list, height) => { const min = Math.min(...list.map(p => p.y)); return list.filter(p => p.y <= min + height); };
const highest = (list, height) => { const max = Math.max(...list.map(p => p.y)); return list.filter(p => p.y >= max - height); };
const centre = list => list.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(list.length);

// Axe de l'articulation : la largeur de l'extremite basse de l'os (condyles), ou la ligne des deux malleoles.
function findAxis(joint, positionsOf) {
  if (joint.axis === 'malleoli') {
    const inner = centre(lowest(points(positionsOf('right tibia')), 0.006)), outer = centre(lowest(points(positionsOf('right fibula')), 0.006));
    const axis = inner.clone().sub(outer).normalize();
    return { pivot: inner.add(outer).multiplyScalar(0.5), axis: axis.x < 0 ? axis.negate() : axis };
  }
  if (joint.axis === 'humeral head' || joint.axis === 'femoral head') {
    // La tete : le haut et le cote interne de l'os (a droite, les x les plus grands).
    const all = points(positionsOf(joint.axis === 'humeral head' ? 'right humerus' : 'right femur'));
    const top = Math.max(...all.map(p => p.y)), inner = Math.max(...all.filter(p => p.y > top - 0.06).map(p => p.x));
    const pivot = centre(all.filter(p => p.y > top - 0.06 && p.x > inner - 0.04));
    return { pivot, axis: joint.axis === 'humeral head' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0) };
  }
  if (joint.axis === 'forearm') {
    // De la tete du radius a la tete de l'ulna, en bas.
    const pivot = centre(highest(points(positionsOf('right radius')), 0.012));
    return { pivot, axis: pivot.clone().sub(centre(lowest(points(positionsOf('right ulna')), 0.012))).normalize() };
  }
  if (joint.axis === 'wrist') {
    const { direction } = spread2d(lowest(points(positionsOf('right radius')), 0.012));
    return { pivot: centre(points(positionsOf('right lunate'))), axis: direction.x < 0 ? direction.negate() : direction };
  }
  const [bone, height] = joint.axis;
  const { center, direction } = spread2d(lowest(points(positionsOf(bone)), height));
  return { pivot: center, axis: direction.x < 0 ? direction.negate() : direction };
}

// Ligne centrale d'un muscle : centre de ses points par tranche, le long de la corde qui joint ses attaches.
function centreLine(list, along, bins = 24) {
  const sums = Array.from({ length: bins }, () => ({ at: new THREE.Vector3(), n: 0 }));
  for (let i = 0; i < list.length; i++) {
    const bin = sums[Math.min(bins - 1, Math.floor(along[i] * bins))];
    bin.at.add(list[i]);
    bin.n++;
  }
  const filled = sums.map((s, i) => (s.n ? { i, at: s.at.divideScalar(s.n) } : null)).filter(Boolean);
  return along.map(t => {
    const x = t * bins - 0.5;
    const next = filled.find(f => f.i >= x) || filled.at(-1), previous = [...filled].reverse().find(f => f.i <= x) || filled[0];
    return previous.at.clone().lerp(next.at, next.i === previous.i ? 0 : (x - previous.i) / (next.i - previous.i));
  });
}

// Part de rotation suivie par chaque point : rapport des distances a l'os fixe et a l'os mobile, lisse sur la surface.
function skinWeights(rest, index, fixed, moving) {
  const near = (x, y, z, cloud) => {
    let best = Infinity;
    for (let i = 0; i < cloud.length; i += 3) {
      const d = (cloud[i] - x) ** 2 + (cloud[i + 1] - y) ** 2 + (cloud[i + 2] - z) ** 2;
      if (d < best) best = d;
    }
    return best;
  };
  const n = rest.length / 3;
  let weight = new Float32Array(n);
  for (let v = 0; v < n; v++) {
    const f = near(rest[v * 3], rest[v * 3 + 1], rest[v * 3 + 2], fixed), m = near(rest[v * 3], rest[v * 3 + 1], rest[v * 3 + 2], moving);
    weight[v] = f / (f + m || 1);
  }
  for (let pass = 0; pass < 14; pass++) {
    const sum = Float32Array.from(weight), count = new Uint16Array(n).fill(1);
    for (let t = 0; t < index.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = index[t + e], b = index[t + (e + 1) % 3];
      sum[a] += weight[b]; count[a]++;
      sum[b] += weight[a]; count[b]++;
    }
    weight = sum.map((x, v) => x / count[v]);
  }
  return weight;
}

// parts : descriptions des pieces ; renvoie { set(angle), restore() }.
export function createMotion(viewer, parts, id) {
  const joint = JOINTS[id];
  if (joint.chain) {
    const chain = createRig(viewer, parts, id, part => !!muscleOf(id, part));
    return { ...chain, near: i => chain.near(i) || joint.frame.test(parts[i].en) };
  }
  const positionsOf = en => {
    const item = viewer.parts[parts.findIndex((p, i) => p.en === en && viewer.parts[i])];
    if (!item) throw new Error(`piece absente : ${en}`);
    return item.mesh.geometry.attributes.position.array;
  };
  const { pivot, axis } = findAxis(joint, positionsOf);
  const heel = joint.heel && (() => {
    const all = points(positionsOf(joint.heel)), back = Math.min(...all.map(p => p.z));
    return centre(all.filter(p => p.z <= back + 0.006));
  })();
  // Haut de la chaine du mollet : le point le plus haut des muscles qui la composent.
  let calfTop = pivot.y;
  viewer.parts.forEach((item, i) => { if (item && muscleOf(id, parts[i])?.mode === 'calf') calfTop = Math.max(calfTop, item.box.max.y); });

  // Nuages de points des os, pour le mode "skin".
  const cloud = test => {
    const out = [];
    viewer.parts.forEach((item, i) => {
      if (!item || !test(parts[i], item)) return;
      const a = item.mesh.geometry.attributes.position.array;
      for (let v = 0; v < a.length; v += 6) out.push(a[v], a[v + 1], a[v + 2]);
    });
    return Float32Array.from(out);
  };
  const mobile = (part, item) => part.layer === 2 && !muscleOf(id, part) && joint.bones(part, item.center, pivot);
  const fixedCloud = joint.fixed && cloud(part => joint.fixed.test(part.en)), mobileCloud = joint.fixed && cloud(mobile);

  const moving = [];
  viewer.parts.forEach((item, i) => {
    if (!item) return;
    const part = parts[i], muscle = muscleOf(id, part);
    const rigid = mobile(part, item);
    const patella = joint.patella?.test(part.en);
    if (!muscle && !rigid && !patella) return;
    const geometry = item.mesh.geometry, rest = geometry.attributes.position.array.slice();
    const entry = { geometry, rest, mode: patella ? 'patella' : rigid ? 'rigid' : muscle.mode, role: muscle?.role, end: muscle?.end || 0.86 };
    const list = points(rest);
    if (muscle?.mode === 'wrap') entry.weight = list.map(p => smooth(pivot.y + muscle.band[0], pivot.y - muscle.band[1], p.y));
    if (muscle?.mode === 'skin') entry.weight = skinWeights(rest, geometry.index.array, fixedCloud, mobileCloud);
    if (muscle?.mode === 'calf') entry.weight = list.map(p => Math.min(1, Math.max(0, (calfTop - p.y) / (calfTop - heel.y))));
    if (muscle?.mode === 'chord') {
      entry.origin = centre(highest(list, 0.012));
      entry.insertion = centre(lowest(list, 0.012));
      const chord = entry.insertion.clone().sub(entry.origin), length = chord.lengthSq();
      entry.weight = list.map(p => Math.min(1, Math.max(0, p.clone().sub(entry.origin).dot(chord) / length)));
      entry.line = centreLine(list, entry.weight);
    }
    moving.push(entry);
  });

  const turn = new THREE.Quaternion(), p = new THREE.Vector3(), q = new THREE.Vector3(), shift = new THREE.Vector3();
  const rotate = (v, angle) => v.sub(pivot).applyQuaternion(turn.setFromAxisAngle(axis, angle)).add(pivot);
  // Epaississement a volume constant : un muscle raccourci d'un quart est environ 15 % plus epais.
  const swell = (rest, now) => Math.min(1.35, Math.max(0.92, Math.sqrt(rest / now)));

  function deform(entry, angle) {
    const { geometry, rest, mode, weight } = entry;
    const out = geometry.attributes.position.array;
    let grow = 1;
    if (mode === 'chord') {
      const end = rotate(entry.insertion.clone(), angle);
      grow = swell(entry.insertion.distanceTo(entry.origin), end.distanceTo(entry.origin));
      shift.copy(end).sub(entry.insertion);
    }
    if (mode === 'calf') {
      const end = rotate(heel.clone(), angle);
      grow = entry.role === 'flexor' ? swell(calfTop - heel.y, calfTop - end.y) : 1;
      shift.copy(end).sub(heel);
    }
    for (let v = 0; v < rest.length / 3; v++) {
      p.fromArray(rest, v * 3);
      if (mode === 'rigid') rotate(p, angle);
      else if (mode === 'skin') rotate(p, angle * weight[v]);
      else if (mode === 'patella') rotate(p, angle * 0.45);
      else if (mode === 'wrap') {
        // Au-dessus du pivot, seule l'epaisseur tourne : le muscle contourne l'articulation sans partir en arriere.
        const above = Math.max(0, p.y - pivot.y);
        p.y -= above;
        rotate(p, angle * weight[v]).y += above;
      }
      else if (mode === 'calf') {
        const t = weight[v];
        p.addScaledVector(shift, t);
        // La partie charnue (haute) gonfle autour de l'axe de la jambe.
        const belly = 1 + (grow - 1) * Math.sin(Math.PI * Math.min(1, t * 1.5));
        p.x = pivot.x + (p.x - pivot.x) * belly;
        p.z = pivot.z + (p.z - pivot.z) * belly;
      } else {
        const t = weight[v], line = entry.line[v];
        q.copy(p).sub(line).multiplyScalar(1 + (grow - 1) * Math.sin(Math.PI * t)).add(line).addScaledVector(shift, t);
        // Tout pres de l'attache mobile, le muscle tourne avec l'os.
        rotate(p, angle);
        p.lerpVectors(q, p, smooth(entry.end, 1, t));
      }
      p.toArray(out, v * 3);
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    geometry.boundsTree = null; // reconstruit au prochain clic
  }

  // Os du mouvement et leurs supports : le reste du squelette peut etre masque.
  const close = new Set();
  viewer.parts.forEach((item, i) => { if (item && (mobile(parts[i], item) || joint.fixed?.test(parts[i].en) || joint.frame.test(parts[i].en) || joint.patella?.test(parts[i].en))) close.add(i); });

  let current = 0;
  return {
    near: i => close.has(i),
    pivot, axis,
    get angle() { return current; },
    set(angle) {
      if (Math.abs(angle - current) < 1e-4) return;
      current = angle;
      for (const entry of moving) deform(entry, angle);
      viewer.invalidate();
    },
    restore() {
      for (const { geometry, rest } of moving) {
        geometry.attributes.position.array.set(rest);
        geometry.attributes.position.needsUpdate = true;
        geometry.computeVertexNormals();
        geometry.computeBoundingSphere();
        geometry.boundsTree = null;
      }
      current = 0;
      viewer.invalidate();
    },
  };
}

// Pieces montrees pendant un mouvement : le squelette et les muscles concernes.
export const shownDuring = id => part => (!JOINTS[id].hide?.test(part.en) && (muscleOf(id, part) || part.layer === 2) ? 'solid' : false);
// Muscles qui agissent et muscles opposes pendant une phase.
export function acting(id, phase) {
  const { acting: roles, phases } = JOINTS[id];
  if (roles) return roles[phase].map(re => part => !!muscleOf(id, part) && re.test(part.en));
  const role = wanted => part => muscleOf(id, part)?.role === wanted, both = [role('flexor'), role('extensor')];
  return Object.keys(phases)[0] === phase ? both : both.reverse();
}
export const framing = id => named(JOINTS[id].frame);
