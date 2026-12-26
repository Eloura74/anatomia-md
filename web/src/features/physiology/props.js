// Accessoires des animations : le bol alimentaire de la deglutition (cas cliniques : voir cases.js).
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

const PROPS = {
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
