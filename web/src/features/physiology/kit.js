// Outils communs des scenes animees (cas cliniques et voyages) : reperes dans le temps, zones peintes, deformations reversibles,
// petits objets dessines. Rien ici n'est anatomique : ce sont les pieces du modele qui donnent les positions.
import * as THREE from 'three';
import { spine } from './props.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = c => new THREE.Color(c);
export const clamp = x => Math.min(1, Math.max(0, x)), smooth = x => { const t = clamp(x); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
// Valeur a l'instant T, entre des reperes [temps, valeur].
export function track(T, keys) {
  if (T <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (T < keys[i][0]) return mix(keys[i - 1][1], keys[i][1], smooth((T - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])));
  return keys.at(-1)[1];
}
export const cloud = (geometry, step = 1) => { const p = geometry.attributes.position, out = []; for (let i = 0; i < p.count; i += step) out.push(V().fromBufferAttribute(p, i)); return out; };
export const nearest = (list, at) => list.reduce((best, p) => Math.min(best, p.distanceToSquared(at)), Infinity) ** 0.5;
export const topOf = item => { const c = item.box.getCenter(V()); c.y = item.box.max.y; return c; };
export const bottomOf = item => { const c = item.box.getCenter(V()); c.y = item.box.min.y; return c; };
export const boxOf = items => items.reduce((b, i) => b.union(i.box), new THREE.Box3());
export const beatAt = (clock, shift = 0) => { const t = ((clock - shift) / 0.95 % 1 + 1) % 1; return Math.exp(-(((t - 0.2) / 0.1) ** 2)); };
// Suite pseudo-aleatoire fixe : la meme scene au meme instant.
export const random = seed => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };

// Coupe les aretes trop longues : les zones et les fragments ont besoin de plus de points que le modele n'en a.
export function refine(source, edge, keep = () => true, limit = 40000) {
  const p = source.attributes.position, n = source.attributes.normal, at = [], up = [];
  for (let i = 0; i < p.count; i++) { at.push(V().fromBufferAttribute(p, i)); up.push(V().fromBufferAttribute(n, i)); }
  let tris = [];
  const index = source.index.array;
  for (let t = 0; t < index.length; t += 3) { const f = [index[t], index[t + 1], index[t + 2]]; if (keep(at[f[0]]) || keep(at[f[1]]) || keep(at[f[2]])) tris.push(f); }
  for (let round = 0; round < 9 && tris.length < limit; round++) {
    const middle = new Map(), next = [];
    let cuts = 0;
    const half = (a, b) => {
      if (at[a].distanceTo(at[b]) <= edge) return -1;
      const key = a < b ? a * 1e7 + b : b * 1e7 + a;
      if (!middle.has(key)) { cuts++; middle.set(key, at.push(at[a].clone().add(at[b]).multiplyScalar(0.5)) - 1); up.push(up[a].clone().add(up[b]).normalize()); }
      return middle.get(key);
    };
    for (const [a, b, c] of tris) {
      const x = half(a, b), y = half(b, c), z = half(c, a), count = (x >= 0) + (y >= 0) + (z >= 0);
      if (!count) next.push([a, b, c]);
      else if (count === 3) next.push([a, x, z], [x, b, y], [z, y, c], [x, y, z]);
      else if (count === 1) next.push(...(x >= 0 ? [[a, x, c], [x, b, c]] : y >= 0 ? [[b, y, a], [y, c, a]] : [[c, z, b], [z, a, b]]));
      else next.push(...(x < 0 ? [[c, z, y], [z, a, b], [z, b, y]] : y < 0 ? [[a, x, z], [x, b, c], [x, c, z]] : [[b, y, x], [y, c, a], [y, a, x]]));
    }
    tris = next;
    if (!cuts) break;
  }
  return { at, up, tris };
}

// Metal et plastique : gris moyen, presque sans lueur propre, sinon le halo du rendu lumiere les brule.
export const STEEL = '#6f8294', steel = () => solid(STEEL, 0.06, { metalness: 0.1, roughness: 0.75 });
export const solid = (color, glow = 0.45, extra) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.5, ...extra });
export function lump(color, radius, rough = 0, detail = 3) {
  const geometry = new THREE.IcosahedronGeometry(radius, detail), p = geometry.attributes.position, v = V();
  if (rough) for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().multiplyScalar(5 / radius); v.multiplyScalar(1 + rough * (Math.sin(n.x * 1.7) + Math.sin(n.y * 2.3 + 1) + Math.sin(n.z * 1.9 + 2)) / 3); p.setXYZ(i, v.x, v.y, v.z); }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, solid(color));
  mesh.renderOrder = 6;
  return mesh;
}
// Tube le long d'une ligne, dont on ne montre que le debut (part de 0 a 1).
export function hose(line, radius) {
  const curve = new THREE.CatmullRomCurve3(line, false, 'centripetal'), geometry = new THREE.TubeGeometry(curve, 90, radius, 8), mesh = new THREE.Mesh(geometry, steel());
  mesh.renderOrder = 6;
  const total = geometry.index.count;
  return { mesh, curve, show(part) { mesh.visible = part > 0.005; geometry.setDrawRange(0, Math.floor(total * clamp(part) / 48) * 48); } };
}

// Zone peinte sur une piece. info(v) donne les parametres d'un point (null : hors de la zone).
export class Patch {
  constructor(item, info, { edge = 0.004, lift = 4e-4, glow = 0.42 } = {}) {
    const { at, up, tris } = refine(item.mesh.geometry, edge, v => !!info(v)), id = new Map(), list = [];
    const use = i => { if (!id.has(i)) id.set(i, list.push(i) - 1); return id.get(i); };
    const index = tris.flatMap(f => f.map(use));
    this.base = list.map(i => at[i]); this.up = list.map(i => up[i]); this.data = this.base.map(info); this.lift = lift; this.item = item;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(list.length * 3), 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(list.length * 4), 4));
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.65, emissive: '#ffffff', emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    // La lueur suit la couleur peinte, pas une teinte unique.
    this.mesh.material.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ' + glow.toFixed(2) + ';'); };
    this.mesh.renderOrder = 4;
    // En coupe, la meme teinte est reportee sur les faces arriere, qui figurent la section.
    const inside = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.9, side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    inside.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed -= normal * 0.0009;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>', 'gl_FragColor.rgb = linearToOutputTexel(vec4(vColor.rgb * 0.75, 1.0)).rgb;');
    };
    this.back = new THREE.Mesh(geometry, inside);
    this.back.visible = false; this.back.userData.section = true; this.back.renderOrder = 4;
    this.mesh.add(this.back);
    this.key = '';
  }
  // paint(data) -> [r, g, b, a] ; swell(data) -> metres ; warp(v) deplace le point avec la piece. key : rien n'est refait s'il ne change pas.
  set(key, paint, swell, warp) {
    if (key === this.key) return;
    this.key = key;
    const { position, color } = this.mesh.geometry.attributes, v = V();
    let seen = 0;
    this.base.forEach((b, i) => {
      const d = this.data[i], c = d ? paint(d) : [0, 0, 0, 0];
      seen = Math.max(seen, c[3]);
      color.array.set(c, i * 4);
      v.copy(b);
      if (warp) warp(v, d);
      v.addScaledVector(this.up[i], this.lift + (d && swell ? swell(d) : 0)).toArray(position.array, i * 3);
    });
    position.needsUpdate = color.needsUpdate = true;
    this.mesh.visible = seen > 0.01;
    this.mesh.geometry.computeVertexNormals();
    this.mesh.geometry.computeBoundingSphere();
  }
}

// Deforme les pieces du modele elles-memes, puis les rend intactes.
export class Warp {
  constructor(items, info) { this.list = items.map(item => { const p = item.mesh.geometry.attributes.position; return { p, rest: p.array.slice(), data: cloud(item.mesh.geometry).map(v => info(v, item)) }; }); this.key = ''; }
  set(key, move) {
    if (key === this.key) return;
    this.key = key;
    const v = V();
    for (const { p, rest, data } of this.list) { for (let i = 0; i < p.count; i++) { v.fromArray(rest, i * 3); move(v, data[i]); v.toArray(p.array, i * 3); } p.needsUpdate = true; }
  }
  restore() { for (const { p, rest } of this.list) { p.array.set(rest); p.needsUpdate = true; } }
}
export const q = (x, n = 200) => Math.round(x * n);
// Agrandit une piece autour d'un point donne, apres les effets de couleur.
export const place = (item, s, pivot, shift = V()) => { const k = Array.isArray(s) ? V(...s) : V(s, s, s); item.mesh.scale.copy(k); item.mesh.position.copy(pivot).multiply(V(1, 1, 1).sub(k)).add(item.offset).add(shift); };


export const rgba = (c, a) => [c.r, c.g, c.b, a];
// Ligne centrale d'un conduit du modele, depuis le point le plus proche de "from", allegee : une courbe y passe sans sortir du conduit.
export function along(item, from, keep = 26) {
  const { line } = spine(item, from), step = Math.max(1, Math.ceil(line.length / keep));
  return line.filter((_, i) => i === line.length - 1 || (i % step === 0 && line.length - 1 - i >= step * 0.6));
}
export const curveOf = line => new THREE.CatmullRomCurve3(line.filter((p, i) => !i || p.distanceTo(line[i - 1]) > 5e-4), false, 'centripetal');
