// STL (BodyParts3D 3.0) -> geometrie simplifiee, quantifiee et compressee (meshoptimizer).
// usage : node build_meshes.mjs <dossier stl> <meta.json> <dossier sortie> [triangles cibles]
import fs from 'node:fs';
import path from 'node:path';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';

const [stlDir, metaFile, outDir, budgetArg] = process.argv.slice(2);
const budget = Number(budgetArg || 2400000);
await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
const meta = JSON.parse(fs.readFileSync(metaFile));
fs.mkdirSync(outDir, { recursive: true });

// Lecture d'un STL binaire et soudure des sommets identiques.
function readStl(file) {
  const data = fs.readFileSync(file);
  const count = data.readUInt32LE(80);
  if (data.length < 84 + count * 50) throw new Error('STL tronque : ' + file);
  const seen = new Map(), positions = [], indices = new Uint32Array(count * 3);
  for (let t = 0; t < count; t++) {
    for (let c = 0; c < 3; c++) {
      const at = 84 + t * 50 + 12 + c * 12;
      const x = data.readFloatLE(at), y = data.readFloatLE(at + 4), z = data.readFloatLE(at + 8);
      const key = `${x},${y},${z}`;
      let v = seen.get(key);
      if (v === undefined) {
        v = positions.length / 3;
        seen.set(key, v);
        // BodyParts3D (mm, Z vers le haut, avant -Y) -> scene (m, Y vers le haut, avant +Z).
        positions.push(x / 1000, z / 1000, -y / 1000);
      }
      indices[t * 3 + c] = v;
    }
  }
  return { positions: new Float32Array(positions), indices };
}

const meshes = meta.parts.map(p => readStl(path.join(stlDir, p.id + '.stl')));
const total = meshes.reduce((n, m) => n + m.indices.length / 3, 0);
const ratio = Math.min(1, budget / total);

const files = {};
let kept = 0, worst = 0;
meta.parts.forEach((part, i) => {
  const { positions, indices } = meshes[i];
  const source = indices.length / 3;
  // La peau et les grandes nappes gardent une part plus faible ; les petites pieces restent entieres.
  const target = Math.min(source, Math.max(900, Math.round(source * ratio * (source > 300000 ? 0.6 : 1.15))));
  const [simple, error] = MeshoptSimplifier.simplify(indices, positions, 3, target * 3, 0.0012, ['ErrorAbsolute']);
  worst = Math.max(worst, error);
  const tris = new Uint32Array(simple);
  const [remap, unique] = MeshoptEncoder.reorderMesh(tris, true, true);
  const box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  const old = new Int32Array(unique).fill(-1);
  for (let v = 0; v < remap.length; v++) if (remap[v] !== 0xffffffff) old[remap[v]] = v;
  for (let v = 0; v < unique; v++) for (let a = 0; a < 3; a++) {
    const value = positions[old[v] * 3 + a];
    box.min[a] = Math.min(box.min[a], value);
    box.max[a] = Math.max(box.max[a], value);
  }
  const quantized = new Uint16Array(unique * 4);
  for (let v = 0; v < unique; v++) for (let a = 0; a < 3; a++) {
    const size = box.max[a] - box.min[a] || 1;
    quantized[v * 4 + a] = Math.round((positions[old[v] * 3 + a] - box.min[a]) / size * 65535);
  }
  const vb = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(quantized.buffer), unique, 8);
  const ib = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(tris.buffer, tris.byteOffset, tris.byteLength), tris.length, 4);
  const file = files[part.layer] ||= { chunks: [], size: 0 };
  part.mesh = {
    v: unique, i: tris.length, vo: file.size, vl: vb.length, io: file.size + vb.length, il: ib.length,
    min: box.min.map(n => +n.toFixed(5)), max: box.max.map(n => +n.toFixed(5)),
  };
  file.chunks.push(vb, ib);
  file.size += vb.length + ib.length;
  kept += tris.length / 3;
});

meta.files = {};
for (const [layer, file] of Object.entries(files)) {
  const name = `layer${layer}.bin`;
  fs.writeFileSync(path.join(outDir, name), Buffer.concat(file.chunks));
  meta.files[layer] = { name, bytes: file.size };
}
meta.stats = { parts: meta.parts.length, sourceTriangles: total, triangles: kept, maxErrorMm: +(worst * 1000).toFixed(2) };
fs.writeFileSync(path.join(outDir, 'atlas.json'), JSON.stringify(meta));
console.log(meta.stats, meta.files);
