// Accessoires des animations : bol alimentaire, caillot, calcul, trait de fracture, zones touchees.
// ILLUSTRATIF : ces objets n'appartiennent pas au modele anatomique. Leur place est calculee a partir des pieces reelles.
import * as THREE from 'three';
import { centreTree } from '../../engine/flow.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = x => Math.min(1, Math.max(0, x)), smooth = x => { const t = clamp(x); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const points = (geometry, step = 1) => { const p = geometry.attributes.position, out = []; for (let i = 0; i < p.count; i += step) out.push(V().fromBufferAttribute(p, i)); return out; };
const nearest = (list, at) => list.reduce((best, p) => Math.min(best, p.distanceTo(at)), Infinity);
const topOf = item => { const c = item.box.getCenter(V()); c.y = item.box.max.y; return c; };

// Ligne centrale d'un conduit, du point le plus proche de "from" jusqu'au bout de sa branche principale.
export function spine(item, from) {
  const nodes = centreTree(item.mesh.geometry.attributes.position.array, item.mesh.geometry.index.array, from);
  const roots = nodes.filter(n => n.parent < 0), line = [];
  let node = roots.reduce((a, b) => (b.weight > a.weight ? b : a));
  while (node) { line.push(node.at.clone()); node = node.children.length ? nodes[node.children.reduce((a, b) => (nodes[b].weight > nodes[a].weight ? b : a))] : null; }
  return { line, nodes };
}

// Une trentaine de points au plus, bout compris, sans doublon : la courbe reste dans le conduit.
const thin = line => { const step = Math.ceil(line.length / 30); return line.filter((_, i) => i === line.length - 1 || (i % step === 0 && line.length - 1 - i >= step)); };

// Petit objet plein, legerement lumineux dans tous les rendus.
function ball(color, radius, rough = 0) {
  const geometry = new THREE.IcosahedronGeometry(radius, 3), p = geometry.attributes.position, v = V();
  // Le meme point recoit toujours la meme bosse : les facettes restent jointes.
  if (rough) for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().multiplyScalar(5 / radius); v.multiplyScalar(1 + rough * (Math.sin(n.x * 1.7) + Math.sin(n.y * 2.3 + 1) + Math.sin(n.z * 1.9 + 2)) / 3); p.setXYZ(i, v.x, v.y, v.z); }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.5 }));
  mesh.renderOrder = 6;
  return mesh;
}

// Zone d'une piece : meme surface, teintee et gonflee selon un poids de 0 a 1 par sommet.
class Zone {
  constructor(item, weight) {
    const source = item.mesh.geometry, p = source.attributes.position, w = new Float32Array(p.count), v = V(), keep = [];
    for (let i = 0; i < p.count; i++) w[i] = clamp(weight(v.fromBufferAttribute(p, i)));
    const index = source.index.array;
    for (let t = 0; t < index.length; t += 3) if (w[index[t]] + w[index[t + 1]] + w[index[t + 2]] > 0.02) keep.push(index[t], index[t + 1], index[t + 2]);
    const at = new Map(), ids = [], tri = keep.map(i => { if (!at.has(i)) at.set(i, ids.push(i) - 1); return at.get(i); });
    this.base = new Float32Array(ids.flatMap(i => [p.getX(i), p.getY(i), p.getZ(i)]));
    this.normal = new Float32Array(ids.flatMap(i => [source.attributes.normal.getX(i), source.attributes.normal.getY(i), source.attributes.normal.getZ(i)]));
    this.weight = ids.map(i => w[i]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.base.slice(), 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(this.normal.slice(), 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.weight.flatMap(x => [1, 1, 1, x])), 4));
    geometry.setIndex(tri);
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.7, emissiveIntensity: 0.28, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.mesh.renderOrder = 4;
    this.mesh.raycast = () => {};
    this.amount = null;
  }
  // look : couleur, opacite, gonflement en metres.
  set(color, opacity, swell = 0) {
    this.mesh.visible = opacity > 0.01;
    this.mesh.material.color.copy(color);
    this.mesh.material.emissive.copy(color);
    this.mesh.material.opacity = opacity;
    if (this.amount !== null && Math.abs(this.amount - swell) < 2e-5) return;
    this.amount = swell;
    const p = this.mesh.geometry.attributes.position;
    for (let i = 0; i < p.array.length; i++) p.array[i] = this.base[i] + this.normal[i] * (swell * this.weight[Math.floor(i / 3)] + 3e-4);
    p.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

// Passe d'un etat a l'autre : chaque phase a ses valeurs, l'avancement les melange avec celles de la phase precedente.
function states(table) {
  const ids = Object.keys(table);
  return (phase, progress) => {
    const now = table[phase], before = table[ids[ids.indexOf(phase) - 1]] || now, t = smooth(progress / 0.6), out = {};
    for (const key of Object.keys(now)) out[key] = now[key]?.isColor ? before[key].clone().lerp(now[key], t) : mix(before[key], now[key], t);
    return out;
  };
}
const tint = c => new THREE.Color(c);

export const PROPS = {
  // Le modele n'a ni langue ni pharynx : le trajet du bol relie les dents, l'arriere de l'os hyoide et l'oesophage.
  deglutition({ find, add }) {
    const mouth = new THREE.Box3(), [hyoid] = find(p => p.en === 'hyoid bone'), [esophagus] = find(p => p.en === 'esophagus');
    for (const item of find(p => / tooth$/.test(p.en))) mouth.union(item.box);
    const { line } = spine(esophagus, topOf(esophagus)), start = mouth.getCenter(V()), entry = line[0];
    start.z = mix(mouth.min.z, mouth.max.z, 0.55);
    const back = V(start.x, start.y + 0.012, mix(entry.z, mouth.min.z, 0.3)), behind = V(entry.x, hyoid.box.max.y + 0.012, entry.z + 0.006);
    const curve = new THREE.CatmullRomCurve3([start, back, behind, ...thin(line)], false, 'centripetal');
    const bolus = add(ball('#ffb13d', 0.0085, 0.12)), total = curve.getLength();
    const length = (from, to) => { let n = 0; for (let i = 1; i <= 40; i++) n += curve.getPoint(mix(from, to, i / 40)).distanceTo(curve.getPoint(mix(from, to, (i - 1) / 40))); return n; };
    // Bornes des temps, en fraction de la longueur du trajet.
    const count = curve.points.length - 1, a = length(0, 1 / count) / total, b = length(0, 3 / count) / total;
    const range = { mastication: [0, 0.004], propulsion: [0, a], pharynx: [a, b], oesophage: [b, 0.985], estomac: [0.985, 1] };
    return (phase, progress, clock) => {
      const [from, to] = range[phase], t = phase === 'oesophage' ? clamp(progress / 0.92) : smooth(progress / 0.7);
      curve.getPointAt(clamp(mix(from, to, t)), bolus.position);
      if (phase === 'mastication') bolus.position.y += Math.sin(clock * 7) * 0.0018;
      const squeeze = phase === 'oesophage' ? 1 + 0.16 * Math.sin(clock * 6) : 1;
      bolus.scale.set(1 / Math.sqrt(squeeze), squeeze, 1 / Math.sqrt(squeeze)).multiplyScalar(phase === 'estomac' ? Math.max(0.01, 1 - smooth(progress / 0.5)) : 1);
    };
  },

  // Territoire approche : la paroi plus proche de l'artere en aval du caillot que de toute autre artere coronaire.
  infarctus({ find, attach }) {
    const isLad = p => /^anterior interventricular branch of left coronary artery$|^left anterior descending artery$/.test(p.en), [lad] = find(isLad);
    const others = find(p => p.layer === 3 && !isLad(p) && /coronary|circumflex|marginal|posterior descending|posterior left ventricular/.test(p.en)), wall = find(p => /^wall of heart$|^left ventricle$|^interventricular septum$|^right ventricle$/.test(p.en));
    const { line, nodes } = spine(lad, topOf(lad)), cut = Math.max(1, Math.round(line.length * 0.22)), at = line[cut];
    const passed = V().copy(at).sub(line[0]).length(), down = nodes.map(n => n.at).filter(p => p.distanceTo(line[0]) > passed && p.y < at.y + 0.002), up = line.slice(0, cut);
    const rest = [...up, ...others.flatMap(item => points(item.mesh.geometry, 6))];
    const clot = attach(lad, ball('#7c0a12', 0.0032, 0.25));
    clot.position.copy(at);
    const zones = wall.map(item => {
      const zone = new Zone(item, v => { const near = nearest(down, v); return near > 0.05 ? 0 : smooth((nearest(rest, v) - near) / 0.012 + 0.2) * smooth((0.05 - near) / 0.014); });
      attach(item, zone.mesh);
      return zone;
    });
    const at0 = states({
      normal: { clot: 0, color: tint('#7a3cc8'), opacity: 0 }, occlusion: { clot: 1, color: tint('#7a3cc8'), opacity: 0 }, ischemie: { clot: 1, color: tint('#5a3cff'), opacity: 0.75 },
      necrose: { clot: 1, color: tint('#1c1620'), opacity: 0.92 }, reperfusion: { clot: 0, color: tint('#3a2834'), opacity: 0.7 },
    });
    return (phase, progress) => { const s = at0(phase, progress); clot.scale.setScalar(Math.max(0.001, s.clot)); clot.visible = s.clot > 0.02; for (const zone of zones) zone.set(s.color, s.opacity); };
  },

  // Le tibia est separe en deux le long d'un trait irregulier ; aucun fragment n'est ajoute ni retire.
  fracture({ find, add }) {
    const [bone] = find(p => p.en === 'right tibia'), { min, max } = bone.box, height = max.y - min.y, level = min.y + height * 0.42;
    const ring = points(bone.mesh.geometry).filter(p => Math.abs(p.y - level) < 0.012), pivot = ring.reduce((s, p) => s.add(p), V()).divideScalar(ring.length);
    const side = p => p.y - level - (p.x - pivot.x) * 0.75 - Math.sin(p.z * 420) * 0.0016 - Math.sin(p.x * 610 + 1) * 0.0012;
    const half = up => {
      const geometry = bone.mesh.geometry.clone(), p = geometry.attributes.position, tri = [], index = geometry.index.array, c = V(), a = V();
      for (let t = 0; t < index.length; t += 3) { c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(a.fromBufferAttribute(p, index[t + k])); if (side(c.divideScalar(3)) > 0 === up) tri.push(index[t], index[t + 1], index[t + 2]); }
      geometry.setIndex(tri);
      geometry.translate(-pivot.x, -pivot.y, -pivot.z);
      const mesh = add(new THREE.Mesh(geometry, bone.mesh.material));
      mesh.position.copy(pivot);
      return mesh;
    };
    const upper = half(true), lower = half(false), sleeve = new Zone(bone, v => Math.exp(-((side(v) / 0.017) ** 2)));
    add(sleeve.mesh);
    const at = states({
      intact: { gap: 0, color: tint('#c01022'), opacity: 0, swell: 0 }, fracture: { gap: 1, color: tint('#c01022'), opacity: 0, swell: 0 }, hematome: { gap: 1, color: tint('#c01022'), opacity: 0.8, swell: 0.008 },
      calmou: { gap: 0, color: tint('#58b8d8'), opacity: 0.75, swell: 0.009 }, calosseux: { gap: 0, color: tint('#e8cf9a'), opacity: 0.9, swell: 0.0075 }, remodelage: { gap: 0, color: tint('#e8cf9a'), opacity: 0.55, swell: 0.0015 },
    });
    return (phase, progress) => {
      const s = at(phase, progress), split = phase !== 'intact';
      bone.mesh.visible = !split;
      for (const mesh of [upper, lower]) { mesh.visible = split; mesh.material = bone.mesh.material; mesh.renderOrder = bone.mesh.renderOrder; }
      lower.position.copy(pivot).add(V(-0.02, -0.009, -0.006).multiplyScalar(s.gap));
      lower.rotation.set(0.05 * s.gap, 0, 0.1 * s.gap);
      sleeve.set(s.color, s.opacity, s.swell);
    };
  },

  // Calcul du cote droit. Il s'arrete la ou l'uretere rejoint la vessie, l'un de ses trois retrecissements.
  calcul({ find, add }) {
    const [ureter] = find(p => p.en === 'right ureter'), kidneys = find(p => p.cat === 12 && /right/.test(p.en)), box = new THREE.Box3();
    for (const item of kidneys) box.union(item.box);
    const { line } = spine(ureter, topOf(ureter)), inside = line[0].clone().lerp(box.getCenter(V()), 0.45);
    const curve = new THREE.CatmullRomCurve3([inside, ...thin(line)], false, 'centripetal'), stop = curve.getPointAt(0.965);
    const stone = add(ball('#ffd9a0', 0.0042, 0.45)), zone = new Zone(ureter, v => smooth((v.y - stop.y) / 0.03));
    add(zone.mesh);
    const at = states({
      normal: { size: 0, t: 0, opacity: 0, swell: 0 }, formation: { size: 1, t: 0, opacity: 0, swell: 0 }, migration: { size: 1, t: 0.93, opacity: 0, swell: 0 },
      blocage: { size: 1, t: 0.965, opacity: 0.35, swell: 0.0008 }, dilatation: { size: 1, t: 0.965, opacity: 0.6, swell: 0.0035 }, elimination: { size: 1, t: 1, opacity: 0, swell: 0 },
    }), amber = tint('#ff9a1c');
    return (phase, progress, clock) => {
      const s = at(phase, phase === 'migration' ? progress * 0.7 : progress);
      stone.visible = s.size > 0.02;
      stone.scale.setScalar(Math.max(0.001, s.size * (phase === 'elimination' ? 1 - 0.7 * smooth(progress) : 1)));
      curve.getPointAt(clamp(s.t), stone.position);
      stone.rotation.set(clock * 0.4, clock * 0.3, 0);
      zone.set(amber, s.opacity, s.swell);
    };
  },
};

// Cree les accessoires d'une animation ; rend { update, dispose }.
export function createProps(id, viewer, parts) {
  if (!PROPS[id]) return null;
  const made = [];
  const keep = (mesh, parent) => { parent.add(mesh); mesh.raycast = () => {}; made.push(mesh); mesh.material.clippingPlanes = viewer.planes; return mesh; };
  const update = PROPS[id]({
    find: test => viewer.parts.filter((item, i) => item && test(parts[i])),
    add: mesh => keep(mesh, viewer.scene), attach: (item, mesh) => keep(mesh, item.mesh),
  });
  return { update, dispose() { for (const mesh of made) { mesh.removeFromParent(); mesh.geometry.dispose(); } } };
}
