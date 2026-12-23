// Decodage des pieces (tampons meshoptimizer) et calculs de forme.
import * as THREE from 'three';
import { MeshoptDecoder } from 'meshoptimizer/decoder';

export const ready = () => MeshoptDecoder.ready;

// Positions quantifiees sur 16 bits dans la boite de la piece, indices sur 32 bits.
export function decodePart(m, bytes) {
  const packed = new Uint8Array(m.v * 8);
  MeshoptDecoder.decodeVertexBuffer(packed, m.v, 8, bytes.subarray(m.vo, m.vo + m.vl));
  const raw = new Uint8Array(m.i * 4);
  MeshoptDecoder.decodeIndexBuffer(raw, m.i, 4, bytes.subarray(m.io, m.io + m.il));
  const q = new Uint16Array(packed.buffer);
  const positions = new Float32Array(m.v * 3);
  for (let v = 0; v < m.v; v++) for (let a = 0; a < 3; a++) {
    positions[v * 3 + a] = m.min[a] + (q[v * 4 + a] / 65535) * (m.max[a] - m.min[a]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(raw.buffer), 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

// Plus grand axe d'un nuage de points (iteration de puissance sur la covariance).
export function principalAxis(p) {
  const n = p.length / 3, step = Math.max(1, Math.floor(n / 600));
  let cx = 0, cy = 0, cz = 0, count = 0;
  for (let i = 0; i < n; i += step) { cx += p[i * 3]; cy += p[i * 3 + 1]; cz += p[i * 3 + 2]; count++; }
  cx /= count; cy /= count; cz /= count;
  const c = new Float64Array(9);
  for (let i = 0; i < n; i += step) {
    const d = [p[i * 3] - cx, p[i * 3 + 1] - cy, p[i * 3 + 2] - cz];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) c[a * 3 + b] += d[a] * d[b];
  }
  const v = new THREE.Vector3(0.3, 1, 0.2).normalize();
  for (let k = 0; k < 24; k++) {
    v.set(c[0] * v.x + c[1] * v.y + c[2] * v.z, c[3] * v.x + c[4] * v.y + c[5] * v.z, c[6] * v.x + c[7] * v.y + c[8] * v.z).normalize();
  }
  return v;
}
