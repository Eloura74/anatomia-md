// Maillages alleges pour l'affichage : memes sommets, moins de triangles. Chaque niveau garantit un ecart maximal a la forme
// d'origine, en metres ; l'application choisit celui dont l'ecart reste sous le pixel (engine/lod.js).
// Les clics, les mesures, les coupes 2D et les images finies gardent le maillage d'origine.
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

export const ERRORS = [0.0004, 0.0009, 0.0018];

function decode({ v, i, vo, vl, io, il, min, max }, bytes) {
  const packed = new Uint8Array(v * 8), raw = new Uint8Array(i * 4), positions = new Float32Array(v * 3);
  MeshoptDecoder.decodeVertexBuffer(packed, v, 8, bytes.subarray(vo, vo + vl));
  MeshoptDecoder.decodeIndexBuffer(raw, i, 4, bytes.subarray(io, io + il));
  const q = new Uint16Array(packed.buffer);
  for (let n = 0; n < v; n++) for (let a = 0; a < 3; a++) positions[n * 3 + a] = min[a] + (q[n * 4 + a] / 65535) * (max[a] - min[a]);
  return { positions, index: new Uint32Array(raw.buffer) };
}

// Complete mesh.lod = [[debut, longueur, nombre d'indices] ou 0 par niveau] et rend le fichier de chaque couche.
export async function lighten(meta, files) {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const out = {};
  for (const [layer, bytes] of Object.entries(files)) {
    const chunks = [];
    let at = 0;
    for (const part of meta.parts) {
      if (part.layer !== Number(layer)) continue;
      const { positions, index } = decode(part.mesh, bytes);
      part.mesh.closed = closed(positions, index) ? 1 : 0;
      // Une piece du complement a peine plus epaisse que l'ecart admis s'effondrerait : elle garde son maillage, et une largeur minimale a l'ecran.
      const radius = part.x ? halfThickness(positions, index) : Infinity;
      if ([3, 4, 5, 9].includes(part.layer) && radius < 0.004) part.mesh.thin = +radius.toFixed(5);
      let last = index.length;
      part.mesh.lod = ERRORS.map(error => {
        if (error > radius * 0.8) return 0;
        const [simple] = MeshoptSimplifier.simplify(index, positions, 3, 0, error, ['ErrorAbsolute']);
        // Un niveau qui n'allege pas d'un quart le precedent ne vaut pas sa place.
        if (!simple.length || simple.length > last * 0.75) return 0;
        last = simple.length;
        const packed = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(simple.buffer, simple.byteOffset, simple.byteLength), simple.length, 4);
        chunks.push(packed);
        at += packed.length;
        return [at - packed.length, packed.length, simple.length];
      });
    }
    out[layer] = Buffer.concat(chunks);
  }
  return out;
}

// Demi-epaisseur moyenne : deux fois le volume sur l'aire, exacte pour un long cylindre.
export function halfThickness(p, index) {
  let volume = 0, area = 0;
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [a, b, c].flatMap(i => [p[i], p[i + 1] - 1, p[i + 2]]);
    volume += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
    area += Math.hypot((by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az), (bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
  }
  return 2 * (Math.abs(volume) / 6) / (area / 2 || 1);
}

// Une surface est fermee si chaque arete orientee a son inverse (sommets confondus reunis). Seules ces pieces ont une section pleine.
export function closed(positions, index) {
  const ids = new Map(), at = new Uint32Array(positions.length / 3), edges = new Map();
  for (let v = 0; v < at.length; v++) {
    const key = `${positions[v * 3]},${positions[v * 3 + 1]},${positions[v * 3 + 2]}`;
    if (!ids.has(key)) ids.set(key, ids.size);
    at[v] = ids.get(key);
  }
  const n = ids.size;
  for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = at[index[t + k]], b = at[index[t + (k + 1) % 3]];
    if (a === b) continue;
    const key = a < b ? a * n + b : b * n + a;
    edges.set(key, (edges.get(key) || 0) + (a < b ? 1 : -1));
  }
  for (const count of edges.values()) if (count) return false;
  return true;
}
