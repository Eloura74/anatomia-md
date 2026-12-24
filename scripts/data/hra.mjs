// Lecture des GLB du Human Reference Atlas et mise en forme de la geometrie, communes aux organes et au corps.
import fs from 'node:fs';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';

export { MeshoptSimplifier, MeshoptEncoder };

export function readGlb(glbFile) {
  const glb = fs.readFileSync(glbFile);
  const jsonLength = glb.readUInt32LE(12);
  const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength));
  const bin = glb.subarray(20 + jsonLength + 8);
  const parentOf = new Map();
  gltf.nodes.forEach((n, i) => (n.children || []).forEach(c => parentOf.set(c, i)));
  if (gltf.nodes.some(n => n.matrix || n.translation || n.rotation || n.scale)) throw new Error('Transformations de noeud non prises en charge.');

  function accessor(index) {
    const a = gltf.accessors[index], view = gltf.bufferViews[a.bufferView];
    const Type = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType];
    const width = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const stride = view.byteStride || width * Type.BYTES_PER_ELEMENT;
    const start = (view.byteOffset || 0) + (a.byteOffset || 0);
    const out = new Type(a.count * width);
    const data = new DataView(bin.buffer, bin.byteOffset);
    const read = { 5121: 'getUint8', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    for (let i = 0; i < a.count; i++) for (let c = 0; c < width; c++) {
      out[i * width + c] = data[read](start + i * stride + c * Type.BYTES_PER_ELEMENT, true);
    }
    return out;
  }

  // Un objet par maillage, avec la chaine des noms de la racine jusqu'a lui.
  const found = [];
  gltf.nodes.forEach((node, i) => {
    if (node.mesh === undefined) return;
    const chain = [];
    for (let k = i; k !== undefined; k = parentOf.get(k)) chain.unshift(gltf.nodes[k].name || '');
    found.push({ node, chain, group: chain[2] || '', name: node.name });
  });

  // Sommets soudes par position exacte.
  function geometry(node) {
    const seen = new Map(), positions = [], indices = [];
    for (const prim of gltf.meshes[node.mesh].primitives) {
      if ((prim.mode ?? 4) !== 4) continue;
      const p = accessor(prim.attributes.POSITION);
      const source = prim.indices === undefined ? Uint32Array.from({ length: p.length / 3 }, (_, i) => i) : accessor(prim.indices);
      for (const s of source) {
        const x = p[s * 3], y = p[s * 3 + 1], z = p[s * 3 + 2];
        const key = `${x},${y},${z}`;
        let v = seen.get(key);
        if (v === undefined) { v = positions.length / 3; seen.set(key, v); positions.push(x, y, z); }
        indices.push(v);
      }
    }
    return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
  }

  const color = node => {
    const prim = gltf.meshes[node.mesh].primitives[0];
    return (gltf.materials?.[prim.material]?.pbrMetallicRoughness?.baseColorFactor || [0.6, 0.45, 0.4, 1]).slice(0, 3).map(n => +n.toFixed(4));
  };

  return { found, geometry, color };
}

// Table "nom technique -> nom francais".
export const readNames = file => new Map(fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split(/\r?\n/)
  .filter(l => l && !l.startsWith(';')).map(l => l.split('\t')) : []);

// "VH_F_nipple_L" -> { stem: "nipple", side: "L", mark: "" }.
export function splitName(name, group) {
  let stem = name.replace(/^(VH_[MF]_|Allen_|Yao_)/, '');
  let side = '', mark = '';
  let m = stem.match(/^(.*?)_([LR])(?:_([a-z]|\d+))?$/);
  if (m) { stem = m[1]; side = m[2]; mark = m[3] || ''; }
  else if (group !== 'Allen_brain' && (m = stem.match(/^(.*?)_([a-z]|\d)$/))) { stem = m[1]; mark = m[2]; }
  return { stem, side, mark };
}

// Quantification sur 16 bits et compression meshoptimizer. offset : position de depart dans le fichier.
export function pack(positions, tris, offset) {
  const [remap, unique] = MeshoptEncoder.reorderMesh(tris, true, true);
  const old = new Int32Array(unique).fill(-1);
  for (let v = 0; v < remap.length; v++) if (remap[v] !== 0xffffffff) old[remap[v]] = v;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < unique; v++) for (let a = 0; a < 3; a++) {
    const value = positions[old[v] * 3 + a];
    min[a] = Math.min(min[a], value); max[a] = Math.max(max[a], value);
  }
  const quantized = new Uint16Array(unique * 4);
  for (let v = 0; v < unique; v++) for (let a = 0; a < 3; a++) {
    quantized[v * 4 + a] = Math.round((positions[old[v] * 3 + a] - min[a]) / (max[a] - min[a] || 1) * 65535);
  }
  const vb = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(quantized.buffer), unique, 8);
  const ib = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(tris.buffer, tris.byteOffset, tris.byteLength), tris.length, 4);
  return {
    chunks: [vb, ib], size: vb.length + ib.length,
    mesh: { v: unique, i: tris.length, vo: offset, vl: vb.length, io: offset + vb.length, il: ib.length,
      min: min.map(n => +n.toFixed(5)), max: max.map(n => +n.toFixed(5)) },
  };
}
