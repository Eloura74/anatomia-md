// Voisinages mesures sur le maillage, calcules a la construction : near[i] liste les pieces dont la surface passe
// a quelques millimetres de la piece i, de la plus en contact a la moins. C'est une mesure du modele 3D, pas une
// donnee anatomique : la segmentation et la simplification des maillages la rendent approximative.
// La profondeur sous la peau n'est pas calculee : la peau du jeu est une coque epaisse dont on ne distingue pas
// surement la face externe.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer/decoder';

const CELL = 0.0025;  // cote d'une case de la grille de voisinage, en metres
const STEP = 0.002;   // espacement maximal des points poses sur les surfaces
const KEPT = 10;
const MIN_CELLS = 4;  // en dessous, un simple effleurement
const HIDDEN_LAYERS = new Set([0, 7]); // peau, graisse, poils : voisins de tout, donc sans interet

function decode(m, bytes) {
  const packed = new Uint8Array(m.v * 8), raw = new Uint8Array(m.i * 4);
  MeshoptDecoder.decodeVertexBuffer(packed, m.v, 8, bytes.subarray(m.vo, m.vo + m.vl));
  MeshoptDecoder.decodeIndexBuffer(raw, m.i, 4, bytes.subarray(m.io, m.io + m.il));
  const q = new Uint16Array(packed.buffer), positions = new Float32Array(m.v * 3);
  for (let v = 0; v < m.v; v++) for (let a = 0; a < 3; a++) positions[v * 3 + a] = m.min[a] + (q[v * 4 + a] / 65535) * (m.max[a] - m.min[a]);
  return { positions, index: new Uint32Array(raw.buffer) };
}

// Appelle `visit` sur des points repartis sur toute la surface.
function sample({ positions: p, index }, visit) {
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
    let longest = 0;
    for (const [u, v] of [[a, b], [b, c], [c, a]]) longest = Math.max(longest, Math.hypot(p[u] - p[v], p[u + 1] - p[v + 1], p[u + 2] - p[v + 2]));
    const n = Math.min(40, Math.max(1, Math.ceil(longest / STEP)));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const s = i / n, r = j / n, w = 1 - s - r;
      visit(p[a] * w + p[b] * s + p[c] * r, p[a + 1] * w + p[b + 1] * s + p[c + 1] * r, p[a + 2] * w + p[b + 2] * s + p[c + 2] * r);
    }
  }
}

const key = (x, y, z) => ((x + 2048) * 4096 + (y + 2048)) * 4096 + (z + 2048);

export async function relations(meta, folder) {
  await MeshoptDecoder.ready;
  const layers = Object.fromEntries(await Promise.all(Object.entries(meta.files).map(async ([layer, info]) => [layer, await readFile(path.join(folder, info.name))])));
  const meshes = meta.parts.map(part => decode(part.mesh, layers[part.layer]));

  const cells = new Map(); // case -> pieces qui la traversent
  const own = meta.parts.map(() => []);
  meta.parts.forEach((part, i) => {
    if (HIDDEN_LAYERS.has(part.layer)) return;
    sample(meshes[i], (x, y, z) => {
      const k = key(Math.floor(x / CELL), Math.floor(y / CELL), Math.floor(z / CELL));
      const list = cells.get(k);
      if (!list) { cells.set(k, [i]); own[i].push(k); } else if (list[list.length - 1] !== i) { list.push(i); own[i].push(k); }
    });
  });

  const around = [];
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) around.push(key(x, y, z) - key(0, 0, 0));
  const near = meta.parts.map((part, i) => {
    const count = new Map(), seen = new Set();
    for (const k of own[i]) {
      seen.clear();
      for (const shift of around) for (const j of cells.get(k + shift) || []) {
        if (j !== i && !seen.has(j)) { seen.add(j); count.set(j, (count.get(j) || 0) + 1); }
      }
    }
    return [...count].filter(([, n]) => n >= MIN_CELLS).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, KEPT).map(([j]) => j);
  });

  return { near };
}
