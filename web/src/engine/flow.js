// Particules qui suivent la ligne centrale des conduits (vaisseaux, bronches, tube digestif, ureteres).
// La ligne centrale est calculee sur le maillage : distance le long de la surface depuis un point de depart, puis centre de
// chaque anneau a distance egale. ILLUSTRATIF : ni vitesse, ni debit, ni taille des cellules ne sont a l'echelle.
import * as THREE from 'three';

const LIMIT = 2600;

// Distances le long des aretes, depuis un sommet par morceau du maillage (le plus proche de "from").
function surfaceDistance(positions, links, n, from) {
  const distance = new Float64Array(n).fill(Infinity), heap = [];
  const push = (d, v) => {
    let i = heap.push([d, v]) - 1;
    while (i && heap[(i - 1) >> 1][0] > heap[i][0]) { const j = (i - 1) >> 1; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        let m = i;
        for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m], heap[i]];
        i = m;
      }
    }
    return top;
  };
  const gap = (a, b) => Math.hypot(positions[a * 3] - positions[b * 3], positions[a * 3 + 1] - positions[b * 3 + 1], positions[a * 3 + 2] - positions[b * 3 + 2]);
  const order = Array.from({ length: n }, (_, v) => v)
    .map(v => [(positions[v * 3] - from.x) ** 2 + (positions[v * 3 + 1] - from.y) ** 2 + (positions[v * 3 + 2] - from.z) ** 2, v]).sort((a, b) => a[0] - b[0]);
  for (const [, seed] of order) {
    if (distance[seed] < Infinity) continue;
    distance[seed] = 0;
    push(0, seed);
    while (heap.length) {
      const [d, v] = pop();
      if (d > distance[v]) continue;
      for (const w of links[v]) { const next = d + gap(v, w); if (next < distance[w]) { distance[w] = next; push(next, w); } }
    }
  }
  return distance;
}

function edgeLength(positions, index) {
  let sum = 0, n = 0;
  for (let t = 0; t < index.length; t += 9, n++) sum += Math.hypot(...[0, 1, 2].map(a => positions[index[t] * 3 + a] - positions[index[t + 1] * 3 + a]));
  return sum / Math.max(1, n);
}

// Arbre de la ligne centrale : noeuds { at, radius, parent, children, weight }.
export function centreTree(positions, index, from) {
  const n = positions.length / 3, links = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < index.length; t += 3) for (let e = 0; e < 3; e++) { links[index[t + e]].add(index[t + (e + 1) % 3]); links[index[t + (e + 1) % 3]].add(index[t + e]); }
  const distance = surfaceDistance(positions, links, n, from);
  const longest = distance.reduce((m, d) => (d < Infinity && d > m ? d : m), 0), step = Math.max(0.003, longest / 70, edgeLength(positions, index) * 1.7);
  const ring = Array.from(distance, d => (d < Infinity ? Math.floor(d / step) : -1)), owner = new Int32Array(n).fill(-1), nodes = [];
  for (let v = 0; v < n; v++) {
    if (owner[v] >= 0 || ring[v] < 0 || !links[v].size) continue;
    const id = nodes.length, stack = [v], members = [];
    owner[v] = id;
    while (stack.length) {
      const a = stack.pop();
      members.push(a);
      for (const b of links[a]) if (owner[b] < 0 && ring[b] === ring[a]) { owner[b] = id; stack.push(b); }
    }
    const at = new THREE.Vector3();
    for (const a of members) at.add(new THREE.Vector3().fromArray(positions, a * 3));
    at.divideScalar(members.length);
    const radius = members.reduce((s, a) => s + at.distanceTo(new THREE.Vector3().fromArray(positions, a * 3)), 0) / members.length;
    nodes.push({ at, radius, ring: ring[v], members, parent: -1, children: [], weight: 0 });
  }
  nodes.forEach((node, id) => {
    const votes = new Map();
    for (const a of node.members) for (const b of links[a]) if (ring[b] < node.ring) votes.set(owner[b], (votes.get(owner[b]) || 0) + 1);
    const [best] = [...votes].sort((a, b) => b[1] - a[1]);
    if (best) { node.parent = best[0]; nodes[best[0]].children.push(id); }
    node.members = null;
  });
  // Poids d'une branche : la longueur totale qui la suit, pour repartir les particules.
  for (const node of [...nodes].sort((a, b) => b.ring - a.ring)) { node.weight += 1; if (node.parent >= 0) nodes[node.parent].weight += node.weight; }
  // Les bouts d'anneau isoles a la surface ne sont pas des branches : un rameau trop court, a cote d'un plus long, est retire.
  for (const node of nodes) {
    const main = Math.max(0, ...node.children.map(c => nodes[c].weight));
    node.children = node.children.filter(c => nodes[c].weight === main || nodes[c].weight >= 4);
  }
  const kept = new Map(), out = [], stack = nodes.flatMap((n, i) => (n.parent < 0 ? [i] : []));
  while (stack.length) { const i = stack.pop(); kept.set(i, out.push(nodes[i]) - 1); stack.push(...nodes[i].children); }
  for (const node of out) { node.parent = kept.get(node.parent) ?? -1; node.children = node.children.map(c => kept.get(c)); }
  // Un anneau incomplet tire son centre vers la paroi : lissage le long de la branche.
  for (let pass = 0; pass < 3; pass++) {
    const smooth = out.map(node => {
      const next = node.children.length ? out[node.children.reduce((a, b) => (out[b].weight > out[a].weight ? b : a))] : null, previous = out[node.parent];
      return next && previous ? node.at.clone().multiplyScalar(2).add(next.at).add(previous.at).multiplyScalar(0.25) : node.at;
    });
    out.forEach((node, i) => { node.at = smooth[i]; });
  }
  return out;
}

const cache = new WeakMap();
function treeOf(geometry, from) {
  const key = from.toArray().map(x => x.toFixed(3)).join(), known = cache.get(geometry) || {};
  cache.set(geometry, known);
  return known[key] ||= centreTree(geometry.attributes.position.array, geometry.index.array, from);
}

export class Flow {
  constructor(viewer) {
    this.viewer = viewer;
    this.particles = [];
    const geometry = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['tint', 3], ['span', 1]]) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(LIMIT * size), size));
    geometry.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, clipping: true, clippingPlanes: viewer.planes, uniforms: { uScale: { value: 1 }, uLight: { value: 0 } },
      vertexShader: /* glsl */`
        #include <clipping_planes_pars_vertex>
        attribute vec3 tint; attribute float span; uniform float uScale; varying vec3 vTint;
        void main() {
          vTint = tint;
          #include <begin_vertex>
          #include <project_vertex>
          #include <clipping_planes_vertex>
          gl_PointSize = clamp(span * uScale / -mvPosition.z, 1.6, 46.0);
        }`,
      fragmentShader: /* glsl */`
        #include <clipping_planes_pars_fragment>
        uniform float uLight; varying vec3 vTint;
        void main() {
          #include <clipping_planes_fragment>
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0) discard;
          float core = smoothstep(0.55, 0.1, d), halo = pow(1.0 - d, 2.0);
          vec3 color = mix(vTint, vec3(1.0), core * mix(0.38, 0.1, uLight));
          gl_FragColor = vec4(color, max(core * 0.7, halo * 0.35));
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.visible = false;
    viewer.scene.add(this.points);
  }

  // streams : [{ item, direction, color: [r, g, b], from: Vector3 }]
  set(streams) {
    this.particles = [];
    const trees = streams.map(s => {
      const nodes = treeOf(s.item.mesh.geometry, s.from), roots = nodes.filter(n => n.parent < 0 && n.children.length);
      return { ...s, nodes, roots: roots.map(r => nodes.indexOf(r)), leaves: nodes.flatMap((n, i) => (n.children.length || n.parent < 0 ? [] : [i])), size: nodes.length };
    }).filter(t => t.roots.length && t.leaves.length);
    const total = trees.reduce((n, t) => n + t.size, 0), share = Math.min(2.4, 1700 / Math.max(1, total));
    for (const tree of trees) for (let i = 0; i < tree.size * share && this.particles.length < LIMIT; i++) {
      const particle = { tree, at: Math.floor(Math.random() * tree.size), next: -1, t: Math.random(), pace: 0.75 + Math.random() * 0.5, shift: new THREE.Vector3().randomDirection().multiplyScalar(Math.random() * 0.55) };
      this.advance(particle);
      this.particles.push(particle);
    }
    this.points.visible = this.particles.length > 0;
    this.write();
  }

  // Noeud suivant : une branche tiree au sort vers l'aval, le parent vers l'amont ; au bout, retour au depart.
  advance(p) {
    const { nodes, roots, leaves, direction } = p.tree;
    for (let tries = 0; tries < 3; tries++) {
      const node = nodes[p.at];
      if (direction > 0 && node.children.length) {
        let pick = Math.random() * node.children.reduce((s, c) => s + nodes[c].weight, 0);
        p.next = node.children.find(c => (pick -= nodes[c].weight) <= 0) ?? node.children[0];
        return;
      }
      if (direction < 0 && node.parent >= 0) { p.next = node.parent; return; }
      p.at = direction > 0 ? roots[Math.floor(Math.random() * roots.length)] : leaves[Math.floor(Math.random() * leaves.length)];
    }
    p.next = p.at;
  }

  step(dt) {
    if (!this.particles.length) return;
    for (const p of this.particles) {
      const { nodes } = p.tree;
      p.open = this.gate ? this.gate(p.tree.item, nodes[p.at].at) : 1; // part du debit normal, de 0 a 1
      const gap = Math.max(0.0012, nodes[p.at].at.distanceTo(nodes[p.next].at));
      p.t += dt * 0.11 * p.pace * p.open / gap;
      for (let n = 0; p.t >= 1 && n < 4; n++) { p.t -= 1; p.at = p.next; this.advance(p); }
      if (p.t >= 1) p.t = 0;
    }
    this.write();
  }

  write() {
    const { position, tint, span } = this.points.geometry.attributes, v = new THREE.Vector3();
    this.particles.forEach((p, i) => {
      const a = p.tree.nodes[p.at], b = p.tree.nodes[p.next], radius = a.radius + (b.radius - a.radius) * p.t;
      v.lerpVectors(a.at, b.at, p.t).addScaledVector(p.shift, radius);
      this.warp?.(v);
      v.toArray(position.array, i * 3);
      tint.array.set(p.tree.color, i * 3);
      span.array[i] = Math.min(0.0055, Math.max(0.0016, radius * 0.75)) * (0.35 + 0.65 * (p.open ?? 1));
    });
    for (const attribute of [position, tint, span]) attribute.needsUpdate = true;
    this.points.geometry.setDrawRange(0, this.particles.length);
    const { viewer } = this, light = viewer.style === 'classic' && viewer.stage.light;
    this.material.uniforms.uScale.value = viewer.renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(viewer.camera.fov / 2)));
    this.material.uniforms.uLight.value = light ? 1 : 0;
    const blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
    if (this.material.blending !== blending) { this.material.blending = blending; this.material.needsUpdate = true; }
  }

  clear() { this.set([]); }
}
