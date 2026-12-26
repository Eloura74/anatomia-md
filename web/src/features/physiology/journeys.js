// Voyages : la camera suit un trajet calcule sur les pieces du modele (ligne centrale des conduits, centre des noyaux).
// Quand une structure manque, le trajet le dit : le passage est en pointille et l'etiquette l'annonce.
import * as THREE from 'three';
import { centreTree } from '../../engine/flow.js';
import { V, clamp, smooth, mix, track, topOf, bottomOf, boxOf, lump, curveOf } from './kit.js';
import { createMotion } from './motion.js';

const mid = item => item.box.getCenter(V());
const sample = (item, max = 900) => { const p = item.mesh.geometry.attributes.position, step = Math.max(1, Math.floor(p.count / max)), out = []; for (let i = 0; i < p.count; i += step) out.push(V().fromBufferAttribute(p, i)); return out; };
// Endroit ou deux pieces se touchent.
function joint(a, b) { let best = null, gap = Infinity; const list = sample(b, 500); for (const p of sample(a, 700)) for (const r of list) { const d = p.distanceToSquared(r); if (d < gap) { gap = d; best = [p, r]; } } return best[0].clone().lerp(best[1], 0.5); }
// Chemin a l'interieur d'un conduit, de "from" jusqu'au point de sa ligne centrale le plus proche de "to".
function through(item, from, to, keep = 24) {
  const tree = centreTree(item.mesh.geometry.attributes.position.array, item.mesh.geometry.index.array, from), line = [];
  let node = tree.reduce((a, b) => (b.at.distanceToSquared(to) < a.at.distanceToSquared(to) ? b : a));
  while (node) { line.unshift(node.at.clone()); node = tree[node.parent]; }
  const step = Math.max(1, Math.ceil(line.length / keep));
  return line.filter((_, i) => i === line.length - 1 || (i % step === 0 && line.length - 1 - i >= step * 0.6));
}
function chain(items, start, end) {
  const joints = items.slice(1).map((b, i) => joint(items[i], b));
  return items.map((item, i) => through(item, joints[i - 1] || start, joints[i] || end));
}

// legs : [{ line, far, view, dotted }], une par etape. La camera vise la lueur ; far est le rayon de la region montree.
function journey({ add }, legs, { color = '#ffd9a0', notes = [], extra } = {}) {
  const all = legs.flatMap(l => l.line), curve = curveOf(all);
  curve.arcLengthDivisions = 1200;
  // Part du trajet a la fin de chaque etape, lue sur la courbe elle-meme.
  let from = 0;
  const stops = [0, ...legs.map((leg, i) => {
    if (i === legs.length - 1) return 1;
    const end = leg.line.at(-1); let best = from, gap = Infinity;
    for (let s = from; s <= 1; s += 0.002) { const d = curve.getPointAt(Math.min(1, s)).distanceToSquared(end); if (d < gap) { gap = d; best = s; } else if (gap < 1e-6 && d > gap * 40) break; }
    from = best; return best;
  })];
  const where = T => { const i = Math.min(legs.length - 1, Math.floor(T)), t = clamp(T - i); return clamp(mix(stops[i], stops[i + 1], mix(t, smooth(t), 0.4))); };
  const light = add(lump(color, 0.0022, 0, 2)), tail = add(new THREE.InstancedMesh(new THREE.SphereGeometry(0.0013, 8, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 }), 26)), m = new THREE.Matrix4(), v = V(), total = curve.getLength();
  light.renderOrder = tail.renderOrder = 8; light.material.depthTest = tail.material.depthTest = false; tail.frustumCulled = false;
  const dotted = legs.filter(l => l.dotted).map(l => { const line = curveOf(l.line), n = 18, dots = add(new THREE.InstancedMesh(new THREE.SphereGeometry(0.0011, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe0a0', depthTest: false }), n)); for (let i = 0; i < n; i++) dots.setMatrixAt(i, m.identity().setPosition(line.getPointAt(i / (n - 1)))); dots.renderOrder = 7; dots.frustumCulled = false; return dots; });
  const key = (T, pick) => track(T, legs.flatMap((l, i) => [[i + (i ? 0.25 : 0), pick(l)], [i + 0.85, pick(l)]]));
  const size = T => key(T, l => l.far);
  return {
    update(T, clock) {
      const s = where(T), k = size(T) / 0.05;
      curve.getPointAt(s, light.position); light.scale.setScalar(clamp(k) * 0.9 + 0.25 + 0.12 * Math.sin(clock * 5));
      for (let i = 0; i < 26; i++) { curve.getPointAt(clamp(s - (i + 1) * 0.0032 / total), v); tail.setMatrixAt(i, m.makeScale(1, 1, 1).multiplyScalar(1).scale(V(1, 1, 1).multiplyScalar(Math.max(0.02, (1 - i / 26) * clamp(k + 0.2)))).setPosition(v)); }
      tail.instanceMatrix.needsUpdate = true;
      for (const d of dotted) d.visible = true;
      extra?.(T, clock);
    },
    pose(T) {
      const at = curve.getPointAt(where(T)), dir = V(key(T, l => l.view[0]), key(T, l => l.view[1]), key(T, l => l.view[2])).normalize();
      return { target: at, dir, radius: size(T) };
    },
    notes, where: T => curve.getPointAt(where(T)), dotted: T => !!legs[Math.min(legs.length - 1, Math.floor(T))].dotted,
  };
}
const span = (i, text, at) => ({ from: i + 0.12, to: i + 0.95, text, at });

export const JOURNEYS = {
  // 0 veine cave, 1 coeur droit, 2 artere pulmonaire, 3 poumon, 4 coeur gauche, 5 aorte, 6 rein.
  'v-sang'(tools) {
    const { find } = tools, one = re => find(p => re.test(p.en))[0], cavas = find(p => /^inferior vena cava/.test(p.en)).sort((a, b) => a.box.min.y - b.box.min.y), tricuspid = mid(one(/^tricuspid valve$/)), pv = mid(one(/^pulmonary valve$/)), mitral = mid(one(/^mitral valve$/));
    const artery = one(/^right pulmonary artery$/) || one(/^pulmonary artery$/), veins = find(p => p.layer === 4 && /pulmonary vein/.test(p.en)), kidney = one(/^right kidney$/) || find(p => p.cat === 12 && /right/.test(p.en))[0];
    const tree = centreTree(artery.mesh.geometry.attributes.position.array, artery.mesh.geometry.index.array, pv), lungEnd = tree.filter(n => n.at.x < -0.02 && n.at.y > pv.y - 0.05).reduce((a, b) => (b.at.x < a.at.x ? b : a)).at.clone().lerp(pv, 0.08);
    const arteryLine = through(artery, pv, lungEnd), end = arteryLine.at(-1), vein = veins.reduce((a, b) => { const d = i => sample(i, 300).reduce((s, p) => Math.min(s, p.distanceToSquared(end)), Infinity); return d(b) < d(a) ? b : a; }), veinLine = through(vein, mitral, end).reverse();
    const up = one(/^ascending aorta$/), arch = one(/^arch of aorta$|^aortic arch$/), downs = find(p => /^descending aorta/.test(p.en)).sort((a, b) => b.box.max.y - a.box.max.y), renal = one(/^right renal artery$/), aorta = chain([up, arch, ...downs, renal], bottomOf(up), mid(kidney));
    // La derniere portion de l'aorte s'arrete a l'artere renale.
    const dip = tricuspid.clone().lerp(pv, 0.45).add(V(0.004, -0.02, 0.008)), apex = mitral.clone().add(V(0.02, -0.03, 0.02)), cavaLine = chain(cavas, bottomOf(cavas[0]), tricuspid).flat();
    return journey(tools, [
      { line: cavaLine, far: 0.11, view: [-0.45, 0.1, 1] },
      { line: [tricuspid.clone().add(V(-0.01, 0.01, -0.004)), tricuspid, dip, pv], far: 0.062, view: [-0.15, 0.1, 1] },
      { line: arteryLine, far: 0.055, view: [-0.3, 0.1, 1] },
      { line: [end, end.clone().lerp(veinLine[0], 0.5), veinLine[0]], far: 0.03, view: [-0.5, 0.1, 1] },
      { line: [...veinLine.slice(1), mitral.clone().add(V(0, 0.012, -0.012)), mitral, apex, bottomOf(up)], far: 0.062, view: [0.35, 0.08, 1] },
      { line: aorta.slice(0, -1).flat(), far: 0.1, view: [0.55, 0.05, 1] },
      { line: [...aorta.at(-1), mid(kidney)], far: 0.075, view: [-0.35, 0.05, 1] },
    ], { color: '#ff8a70', notes: [span(0, 'Veine cave inférieure', mid(cavas.at(-1))), span(1, 'Ventricule droit', dip), span(2, 'Artère pulmonaire', arteryLine[Math.floor(arteryLine.length / 2)]), span(3, 'Capillaires : absents du modèle', end), span(4, 'Valve mitrale', mitral), span(5, 'Crosse de l’aorte', topOf(arch)), span(6, 'Rein droit', mid(kidney))] });
  },
  // 0 oesophage, 1 estomac, 2 duodenum, 3 jejunum et ileon, 4 colon, 5 rectum.
  'v-aliments'(tools) {
    const { find } = tools, one = re => find(p => p.layer === 6 && re.test(p.en))[0], list = (...all) => all.map(one).filter(Boolean);
    const eso = one(/^esophagus$/), stomach = one(/^stomach$/), duo = list(/^duodenum$|^duodenum superior$/, /^duodenum descending$/, /^duodenum horizontal$/, /^duodenum ascending$/), small = list(/^jejunum$|^jejenum$/, /^ileum$/, /^ileum terminal$/), colon = list(/^colon$|^caecum$/, /^ascending colon$/, /^hepatic flexure/, /^transverse colon$/, /^splenic flexure/, /^descending colon$/, /^sigmoid colon$/), rectum = one(/^rectum$/);
    const lines = chain([eso, stomach, ...duo, ...small, ...colon, rectum], topOf(eso), bottomOf(rectum)), take = (from, n) => lines.slice(from, from + n).flat(), a = 2 + duo.length, b = a + small.length, c = b + colon.length;
    return journey(tools, [
      { line: lines[0], far: 0.085, view: [0.5, 0.05, 1] }, { line: lines[1], far: 0.08, view: [0.25, 0.08, 1] }, { line: take(2, duo.length), far: 0.065, view: [-0.15, 0.08, 1] },
      { line: take(a, small.length), far: 0.095, view: [0.1, 0.05, 1] }, { line: take(b, colon.length), far: 0.12, view: [0.1, 0.05, 1] }, { line: lines[c], far: 0.07, view: [0.9, 0.05, 0.6] },
    ], { color: '#ffd070', notes: [span(0, 'Œsophage', mid(eso)), span(1, 'Estomac', mid(stomach)), span(2, 'Duodénum', mid(duo[0])), span(3, 'Intestin grêle', mid(small[0])), span(4, 'Côlon', topOf(colon[Math.min(3, colon.length - 1)])), span(5, 'Rectum', mid(rectum))] });
  },
  // 0 rein, 1 uretere, 2 vessie, 3 sortie.
  'v-urine'(tools) {
    const { find } = tools, one = re => find(p => re.test(p.en))[0], ureter = one(/^right ureter$/), kidneys = find(p => p.cat === 12 && /right/.test(p.en)), kidney = boxOf(kidneys).getCenter(V()), bladder = boxOf(find(p => /urinary bladder/.test(p.en))), hold = bladder.getCenter(V()), urethra = one(/^urethra$/);
    const line = through(ureter, topOf(ureter), hold, 28), out = urethra ? through(urethra, V(hold.x, urethra.box.max.y, hold.z), V(0, urethra.box.min.y, urethra.box.max.z), 20) : [hold.clone().setY(bladder.min.y + 0.004), hold.clone().setY(bladder.min.y - 0.008)];
    return journey(tools, [
      { line: [boxOf(kidneys).getCenter(V()).lerp(topOf(ureter), -0.6).lerp(kidney, 0.4), kidney.clone().lerp(line[0], 0.6), line[0]], far: 0.07, view: [-0.35, 0.05, 1] },
      { line: line.slice(1), far: 0.075, view: [-0.35, 0.05, 1] }, { line: [line.at(-1).clone().lerp(hold, 0.4), hold], far: 0.055, view: [-0.3, 0.2, 1] }, { line: out, far: 0.07, view: [-0.9, 0.05, 0.6] },
    ], { color: '#ffc040', notes: [span(0, 'Rein droit', kidney), span(1, 'Uretère droit', line[Math.floor(line.length / 2)]), span(2, 'Vessie', hold), span(3, urethra ? 'Urètre' : 'Urètre : absent du modèle', out.at(-1))] });
  },
  // 0 oeil, 1 nerf optique, 2 chiasma et tractus, 3 relais, 4 cortex visuel.
  'v-vue'(tools) {
    const { find, left } = tools, eye = find(p => p.en === 'eyeball' && p.src !== 'mh')[0],
      // Le corps feminin a l'oeil en pieces separees ; le masculin, les deux yeux en une seule.
      ball = eye ? new THREE.Box3().setFromPoints(sample(eye, 4000).filter(p => p.x > 0)) : boxOf(find(p => p.layer === 6 && left(p) && /optic choroid$|sclera|retina$|cornea$/.test(p.en))), centre = ball.getCenter(V()), one = re => find(p => left(p) && re.test(p.en))[0];
    const nerve = one(/optic nerve$/), chiasm = find(p => p.en === 'optic chiasm')[0], tract = one(/optic tract$/), relay = mid(one(/lateral geniculate (body|nucleus)$/)), fan = one(/optic radiation$/), cortex = boxOf(find(p => left(p) && /occipital lobe$|(^| )cuneus$|lingual gyrus/.test(p.en))), end = cortex.getCenter(V()); end.z = mix(cortex.min.z, end.z, 0.6);
    const nerveLine = through(nerve, V(centre.x, centre.y, ball.min.z), mid(chiasm), 18), tractLine = through(tract, mid(chiasm), relay, 14), way = fan ? [relay, mid(fan), end] : [relay, relay.clone().lerp(end, 0.35).add(V(0.012, 0.004, 0)), end];
    return journey(tools, [
      { line: [V(centre.x, centre.y, ball.max.z + 0.05), V(centre.x, centre.y, ball.max.z), centre], far: 0.04, view: [0.8, 0.12, 1] }, { line: nerveLine, far: 0.04, view: [0.7, 0.55, 0.7] },
      { line: [mid(chiasm), ...tractLine], far: 0.036, view: [0.5, 0.75, 0.5] }, { line: [relay.clone().lerp(tractLine.at(-1), 0.3), relay], far: 0.034, view: [0.9, 0.35, 0.2] }, { line: way.slice(1).length > 1 ? way : [relay, end], far: 0.07, view: [0.9, 0.3, -0.5], dotted: !fan },
    ], { color: '#9ff0ff', notes: [span(0, 'Œil gauche', centre), span(1, 'Nerf optique', nerveLine[Math.floor(nerveLine.length / 2)]), span(2, 'Chiasma optique', mid(chiasm)), span(3, 'Corps géniculé latéral', relay), span(4, fan ? 'Radiations optiques' : 'Radiations optiques : absentes du modèle', way[1])] });
  },
  // 0 cortex moteur, 1 descente, 2 tronc cerebral, 3 moelle, 4 muscle.
  'v-geste'(tools) {
    const { find, left, viewer, parts, dispose } = tools, one = re => find(p => left(p) && re.test(p.en))[0], gyrus = one(/precentral gyrus$/), start = mid(gyrus).lerp(topOf(gyrus), 0.55), stem = re => { const item = one(re) || find(p => re.test(p.en))[0], at = mid(item); if (item.box.min.x < -0.004 && item.box.max.x > 0.004) at.x += 0.006; return at; };
    const crus = stem(/peduncle of midbrain$|crus cerebri$/), pons = stem(/^pons$|basilar part of pons$/), bulb = stem(/^medulla oblongata$|pyramidal part of medulla/), segments = find(p => /segment of cervical spinal cord$/.test(p.en)).sort((a, b) => b.box.max.y - a.box.max.y), canal = find(p => p.en === 'central canal of spinal cord')[0];
    const cord = segments.length ? segments.map(mid) : [topOf(canal), bottomOf(canal), bottomOf(canal).add(V(0, -0.03, -0.004))], under = bulb.clone().lerp(cord[0], 0.7), biceps = find(p => /head of right biceps brachii$/.test(p.en)), arm = boxOf(find(p => /^right humerus$/.test(p.en))).getCenter(V());
    let motion = null, last = -1;
    if (parts.some(p => p.en === 'right brachialis') && biceps.length) { motion = createMotion(viewer, parts, 'coude'); dispose(() => motion.restore()); }
    const goal = biceps.length ? boxOf(biceps).getCenter(V()) : arm, cross = cord.map((p, i) => p.clone().add(V(-0.0035 * smooth((i + 1) / 2), 0, 0)));
    return journey(tools, [
      { line: [topOf(gyrus).add(V(0.004, 0.01, 0)), start], far: 0.075, view: [1, 0.45, 0.35] }, { line: [start.clone().lerp(crus, 0.45).add(V(0.006, 0, 0)), crus], far: 0.06, view: [0.9, 0.2, 0.8], dotted: true },
      { line: [pons, bulb, under], far: 0.045, view: [0.55, 0.05, 1] }, { line: cross, far: 0.05, view: [-0.45, 0.05, 1] }, { line: [cross.at(-1).clone().lerp(goal, 0.4).add(V(0, 0.03, 0)), goal], far: 0.15, view: [-0.45, 0.05, 1], dotted: true },
    ], { color: '#a8ffd8', extra: T => { if (!motion) return; const bend = track(T, [[4.35, 0], [4.75, 1]]); if (bend !== last) { last = bend; motion.set(-1.5 * bend); } },
      notes: [span(0, 'Cortex moteur gauche', start), span(1, 'Capsule interne : bras postérieur absent', start.clone().lerp(crus, 0.5)), span(2, 'Tronc cérébral', pons), span(3, 'Croisement, puis moelle', cross[0]), { from: 4.1, to: 4.98, text: biceps.length ? 'Biceps droit ; nerf absent du modèle' : 'Bras droit : muscles et nerf absents', at: goal }] });
  },
  // 0 peau, 1 muscles, 2 os, 3 organes, 4 colonne.
  'v-profondeur'(tools) {
    const { find } = tools, body = find(p => p.en === 'skin')[0].box, chest = boxOf(find(p => p.cat === 11)), c = chest.getCenter(V()), heart = boxOf(find(p => p.cat === 9)).getCenter(V()), spineBox = boxOf(find(p => /thoracic vertebra/.test(p.en))).getCenter(V());
    const front = V(c.x, c.y, body.max.z);
    return { update() {}, notes: [span(0, 'Peau', V(0.03, c.y + 0.03, front.z - 0.03)), span(1, 'Muscles', V(-0.07, c.y + 0.06, chest.max.z)), span(2, 'Cage thoracique', V(0.06, c.y, chest.max.z)), span(3, 'Cœur', heart), span(4, 'Colonne vertébrale', spineBox)],
      pose(T) { const at = V().copy(front).setY(mix(body.getCenter(V()).y, c.y, track(T, [[0.3, 0], [1.2, 1]]))).lerp(spineBox, track(T, [[1, 0], [4.6, 0.95]])), turn = track(T, [[0, 0.12], [1, -0.5], [2, 0.45], [3, 0.2], [4, 0.65], [5, 0.9]]); return { target: at, dir: V(turn, 0.06, 1).normalize(), radius: track(T, [[0, 0.8], [0.25, 0.8], [1.1, 0.26], [2.6, 0.2], [3.6, 0.12], [5, 0.15]]) }; } };
  },
};
