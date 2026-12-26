// Cas cliniques en temps continu. Chaque scene est une fonction du temps T (0 a nombre d'etapes) et de l'horloge (battements,
// respiration) : la frise peut donc etre glissee dans les deux sens. ILLUSTRATIF : caillot, plaque, stent, calcul, trait de
// fracture, drain et trajets sont dessines ; seules les pieces du modele sont anatomiques.
import * as THREE from 'three';
import { centreTree } from '../../engine/flow.js';
import { createMotion } from './motion.js';
import { spine } from './props.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = c => new THREE.Color(c);
const clamp = x => Math.min(1, Math.max(0, x)), smooth = x => { const t = clamp(x); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
// Valeur a l'instant T, entre des reperes [temps, valeur].
export function track(T, keys) {
  if (T <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (T < keys[i][0]) return mix(keys[i - 1][1], keys[i][1], smooth((T - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])));
  return keys.at(-1)[1];
}
const cloud = (geometry, step = 1) => { const p = geometry.attributes.position, out = []; for (let i = 0; i < p.count; i += step) out.push(V().fromBufferAttribute(p, i)); return out; };
const nearest = (list, at) => list.reduce((best, p) => Math.min(best, p.distanceToSquared(at)), Infinity) ** 0.5;
const topOf = item => { const c = item.box.getCenter(V()); c.y = item.box.max.y; return c; };
const bottomOf = item => { const c = item.box.getCenter(V()); c.y = item.box.min.y; return c; };
const boxOf = items => items.reduce((b, i) => b.union(i.box), new THREE.Box3());
const beatAt = (clock, shift = 0) => { const t = ((clock - shift) / 0.95 % 1 + 1) % 1; return Math.exp(-(((t - 0.2) / 0.1) ** 2)); };
// Suite pseudo-aleatoire fixe : la meme scene au meme instant.
const random = seed => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };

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
const STEEL = '#6f8294', steel = () => solid(STEEL, 0.06, { metalness: 0.1, roughness: 0.75 });
const solid = (color, glow = 0.45, extra) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.5, ...extra });
function lump(color, radius, rough = 0, detail = 3) {
  const geometry = new THREE.IcosahedronGeometry(radius, detail), p = geometry.attributes.position, v = V();
  if (rough) for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().multiplyScalar(5 / radius); v.multiplyScalar(1 + rough * (Math.sin(n.x * 1.7) + Math.sin(n.y * 2.3 + 1) + Math.sin(n.z * 1.9 + 2)) / 3); p.setXYZ(i, v.x, v.y, v.z); }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, solid(color));
  mesh.renderOrder = 6;
  return mesh;
}
// Tube le long d'une ligne, dont on ne montre que le debut (part de 0 a 1).
function hose(line, radius) {
  const curve = new THREE.CatmullRomCurve3(line, false, 'centripetal'), geometry = new THREE.TubeGeometry(curve, 90, radius, 8), mesh = new THREE.Mesh(geometry, steel());
  mesh.renderOrder = 6;
  const total = geometry.index.count;
  return { mesh, curve, show(part) { mesh.visible = part > 0.005; geometry.setDrawRange(0, Math.floor(total * clamp(part) / 48) * 48); } };
}

// Zone peinte sur une piece. info(v) donne les parametres d'un point (null : hors de la zone).
class Patch {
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
class Warp {
  constructor(items, info) { this.list = items.map(item => { const p = item.mesh.geometry.attributes.position; return { p, rest: p.array.slice(), data: cloud(item.mesh.geometry).map(v => info(v, item)) }; }); this.key = ''; }
  set(key, move) {
    if (key === this.key) return;
    this.key = key;
    const v = V();
    for (const { p, rest, data } of this.list) { for (let i = 0; i < p.count; i++) { v.fromArray(rest, i * 3); move(v, data[i]); v.toArray(p.array, i * 3); } p.needsUpdate = true; }
  }
  restore() { for (const { p, rest } of this.list) { p.array.set(rest); p.needsUpdate = true; } }
}
const q = (x, n = 200) => Math.round(x * n);
// Agrandit une piece autour d'un point donne, apres les effets de couleur.
const place = (item, s, pivot, shift = V()) => { const k = Array.isArray(s) ? V(...s) : V(s, s, s); item.mesh.scale.copy(k); item.mesh.position.copy(pivot).multiply(V(1, 1, 1).sub(k)).add(item.offset).add(shift); };

const VIOLET = C('#6a35e8'), DARK = C('#241826'), SCAR = C('#5a484b'), RED = C('#c0101c'), CORE = C('#ff2a12');
const rgba = (c, a) => [c.r, c.g, c.b, a];

export const CASES = {
  // T : 0 sain, 1 plaque, 2 occlusion, 3 ischemie, 4 necrose, 5 angioplastie, 6 reperfusion.
  infarctus({ find, add, dispose }) {
    const isLad = p => /^anterior interventricular branch of left coronary artery$|^left anterior descending artery$/.test(p.en), [lad] = find(isLad);
    const vessels = find(p => (p.layer === 3 || p.layer === 4) && /coronary|circumflex|marginal|cardiac vein|interventricular|posterior (descending|left ventricular|veins? of left)|diagonal branch|oblique vein/.test(p.en));
    const others = find(p => p.layer === 3 && !isLad(p) && /coronary|circumflex|marginal|posterior descending|posterior left ventricular/.test(p.en) && !/septal branches of left|diagonal/.test(p.en));
    const wall = find(p => p.cat === 9), painted = find(p => /^wall of heart$|^left ventricle$|^interventricular septum$|^right ventricle$/.test(p.en));
    const { line, nodes } = spine(lad, topOf(lad)), cut = Math.max(2, Math.round(line.length * 0.24)), at = line[cut], along = line[Math.min(line.length - 1, cut + 2)].clone().sub(line[cut - 2]).normalize();
    const radius = Math.min(0.0024, Math.max(0.0013, nodes.reduce((a, b) => (a.at.distanceTo(at) < b.at.distanceTo(at) ? a : b)).radius));
    const passed = at.distanceTo(line[0]), down = nodes.map(n => n.at).filter(p => p.distanceTo(line[0]) > passed && p.y < at.y + 0.002), rest = [...line.slice(0, cut), ...others.flatMap(item => cloud(item.mesh.geometry, 6))];
    const box = boxOf(wall), centre = box.getCenter(V()), reach = Math.max(...down.map(p => p.distanceTo(at))) + 0.02;
    // Territoire approche : plus pres de l'artere en aval du caillot que de toute autre coronaire. s : eloignement du caillot.
    const territory = v => { const near = nearest(down, v); return near > 0.05 ? 0 : smooth((nearest(rest, v) - near) / 0.012 + 0.2) * smooth((0.05 - near) / 0.014); };
    const info = v => { const w = territory(v); return w > 0.02 ? { w, s: clamp(v.distanceTo(at) / reach) } : null; };
    const patches = painted.map(item => { const patch = new Patch(item, info, { edge: 0.0045 }); add(patch.mesh); return patch; });
    // Contraction : les ventricules se resserrent, les atriums un peu avant ; la zone privee de sang suit de moins en moins.
    const low = v => smooth((centre.y + 0.012 - v.y) / 0.03), heart = new Warp([...wall, ...vessels], v => ({ low: low(v), w: territory(v) }));
    dispose(() => heart.restore());
    const slice = line[Math.round(line.length * 0.55)].clone().lerp(centre, 0.4);
    const squeeze = { v: 0, a: 0, lazy: 0 }, beat = (v, d) => v.sub(centre).multiplyScalar(1 - 0.095 * squeeze.v * d.low * (1 - squeeze.lazy * d.w) - 0.05 * squeeze.a * (1 - d.low)).add(centre);
    const face = at.clone().sub(centre).normalize(), turn = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), along), scene = add(new THREE.Group());
    scene.quaternion.copy(turn);
    const plaque = lump('#d6ab3a', radius * 0.95, 0.2), clot = lump('#8a0d14', radius * 1.05, 0.35), balloon = lump('#4d9fc4', radius, 0), stent = new THREE.Group();
    plaque.scale.set(1, 1.9, 1); Object.assign(balloon.material, { transparent: true, opacity: 0.55 });
    const side = face.clone().applyQuaternion(turn.clone().invert()).setY(0).normalize();
    for (let r = 0; r < 6; r++) { const ring = new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => V(Math.cos(i / 24 * 6.2832) * radius, (r - 2.5) * radius * 0.85 + (i % 2 ? 1 : -1) * radius * 0.3, Math.sin(i / 24 * 6.2832) * radius)), true); stent.add(new THREE.Mesh(new THREE.TubeGeometry(ring, 96, radius * 0.07, 5, true), steel())); }
    scene.add(plaque, clot, balloon, stent);
    const wire = hose([...line.slice(0, cut + 1), line[Math.min(line.length - 1, cut + 3)]], radius * 0.16);
    add(wire.mesh);
    const open = T => track(T, [[1.05, 1], [1.9, 0.72], [2.25, 0.6], [2.75, 0], [5.55, 0], [6.1, 1]]);
    let now = 0;
    return {
      update(T, clock) {
        now = T;
        squeeze.v = beatAt(clock); squeeze.a = beatAt(clock, -0.17); squeeze.lazy = track(T, [[3, 0], [3.9, 0.95], [6, 1], [6.9, 0.7]]);
        const pulse = `${q(squeeze.v)}/${q(squeeze.a)}/${q(squeeze.lazy)}`;
        heart.set(pulse, beat);
        const grow = track(T, [[1, 0], [1.9, 1], [5.45, 1], [5.75, 0.55]]), rupture = Math.exp(-(((T - 2.18) / 0.08) ** 2)), mass = track(T, [[2.12, 0], [2.8, 1], [5.35, 1], [5.7, 0]]), press = track(T, [[5.35, 0], [5.6, 1], [5.78, 1], [5.92, 0]]), held = track(T, [[5.38, 0], [5.62, 1]]);
        scene.position.copy(at); beat(scene.position, { low: low(at), w: 0.6 });
        plaque.visible = grow > 0.02; plaque.scale.set(grow, 1.9 * grow, grow).multiplyScalar(1 + 0.12 * rupture); plaque.position.copy(side).multiplyScalar(radius * mix(0.35, 0.95, track(T, [[5.45, 0], [5.7, 1]])));
        plaque.material.emissiveIntensity = 0.18 + 1.6 * rupture;
        clot.visible = mass > 0.02; clot.scale.set(mass, 1.7 * mass, mass);
        balloon.visible = press > 0.02; balloon.scale.set(0.3 + 0.95 * press, 2.6, 0.3 + 0.95 * press);
        stent.visible = held > 0.02; stent.scale.set(0.3 + 0.85 * held, 1, 0.3 + 0.85 * held);
        wire.show(track(T, [[5, 0], [5.3, 1], [5.9, 1], [6.15, 0]]));
        const spread = track(T, [[2.75, 0], [3.8, 1.15]]), dead = track(T, [[4, 0], [4.95, 1.15]]), heal = track(T, [[6.1, 0], [6.95, 1]]), tone = C(), key = `${pulse}/${q(spread)}/${q(dead)}/${q(heal)}`;
        for (const patch of patches) patch.set(key, d => {
          // L'atteinte gagne depuis la region la plus eloignee du caillot ; la mort cellulaire suit avec retard.
          const far = 1 - d.s, hurt = smooth((spread - far * 0.85) / 0.18), gone = smooth((dead - far * 0.95) / 0.2) * smooth((d.w - 0.25) / 0.4);
          tone.copy(VIOLET).lerp(DARK, gone).lerp(SCAR, heal * gone);
          return rgba(tone, d.w * hurt * mix(0.72, 0.9, gone) * (1 - heal * (1 - gone) * 0.95));
        }, null, (v, d) => beat(v, { low: low(v), w: d ? d.w : 0 }));
      },
      gate: (item, v) => (item === lad && v.distanceTo(line[0]) > passed * 0.9 && v.y < at.y + 0.004 ? open(now) : item === lad ? 0.35 + 0.65 * open(now) : 1),
      warp: v => beat(v, { low: low(v), w: 0 }),
      cut: { normal: V(0.25, 0, -1).normalize(), point: slice },
      poses: { cut: { box, view: [-0.1, 0.1, 1] }, heart: { box, view: [0.55, 0.05, 1] }, lesion: { at, radius: 0.017, view: [face.x * 0.7 + 0.2, 0.15, Math.max(0.6, face.z)] } },
      camera: [[0, 'heart'], [0.8, 'heart'], [1.25, 'lesion'], [2.85, 'lesion'], [3.3, 'heart'], [4.95, 'heart'], [5.25, 'lesion'], [6.05, 'lesion'], [6.4, 'heart']],
    };
  },

  // T : 0 sain, 1 trajet, 2 occlusion, 3 penombre, 4 signes, 5 alerte, 6 retrait du caillot.
  avc({ find, add, viewer, parts, dispose, left }) {
    const cortex = find(p => p.layer === 5 && left(p) && /precentral|postcentral|middle frontal|inferior frontal|superior temporal|middle temporal|transverse temporal|supramarginal|angular gyrus|insula|operculum/.test(p.en));
    const insula = find(p => p.layer === 5 && left(p) && /insula/.test(p.en)), core = boxOf(insula.length ? insula : cortex).getCenter(V()), brain = boxOf(find(p => p.layer === 5 && /gyrus|lobe|pole/.test(p.en)));
    const info = v => { const s = v.distanceTo(core) / 0.075; return s < 1.12 ? { s } : null; };
    const patches = cortex.map(item => { const patch = new Patch(item, info, { edge: 0.006, lift: 6e-4 }); add(patch.mesh); return patch; });
    const [carotid] = find(p => p.layer === 3 && /left common carotid/.test(p.en)).sort((a, b) => (b.box.max.y - b.box.min.y) - (a.box.max.y - a.box.min.y)), { line } = spine(carotid, bottomOf(carotid));
    // Au-dessus de la carotide commune, aucune artere dans le modele : le trajet n'est qu'un pointille.
    const neck = line.at(-1), goal = core.clone().add(V(0.004, -0.004, 0)), bend = V(mix(neck.x, goal.x, 0.35), mix(neck.y, goal.y, 0.62), mix(neck.z, goal.z, 0.5)), curve = new THREE.CatmullRomCurve3([...line.filter((_, i) => i % 2 === 0 || i === line.length - 1), bend, goal], false, 'centripetal');
    const lengths = curve.getLengths(300), total = lengths.at(-1), rise = line.slice(1).reduce((s, p, i) => s + p.distanceTo(line[i]), 0) / total;
    const dots = add(new THREE.InstancedMesh(new THREE.SphereGeometry(0.0016, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe0a0', transparent: true, opacity: 0.7 }), 22)), m = new THREE.Matrix4();
    for (let i = 0; i < 22; i++) dots.setMatrixAt(i, m.setPosition(curve.getPointAt(mix(rise, 0.995, i / 21))));
    dots.renderOrder = 6; dots.frustumCulled = false;
    const clot = add(lump('#a3101a', 0.0042, 0.35)), wire = hose(Array.from({ length: 40 }, (_, i) => curve.getPointAt(i / 39)), 0.0007);
    add(wire.mesh);
    // Le bras leve retombe : seulement si le modele a les muscles et les os separes du corps masculin.
    let arm = null;
    if (parts.some(p => p.en === 'right scapula') && parts.some(p => /part of right deltoid$/.test(p.en))) { arm = createMotion(viewer, parts, 'epaule'); dispose(() => arm.restore()); }
    const limb = boxOf(find(p => p.layer === 2 && /^right (humerus|scapula|radius)$|^right forearm bones$/.test(p.en)));
    if (arm) limb.expandByVector(V(0.12, 0.05, 0.02));
    const open = T => track(T, [[1.8, 1], [2.05, 0], [6.5, 0], [6.75, 1]]);
    let now = 0, last = null;
    return {
      update(T, clock) {
        now = T;
        const t = track(T, [[1, 0.02], [1.95, 1], [6.35, 1], [6.8, 0.02]]), there = T > 1 && T < 6.78;
        clot.visible = there; curve.getPointAt(clamp(t), clot.position); clot.rotation.set(clock * 0.9, clock * 0.7, 0);
        dots.material.opacity = track(T, [[0.9, 0], [1.2, 0.8], [2.2, 0.8], [2.6, 0.25], [5.9, 0.25], [6.1, 0.8], [6.9, 0.2]]); dots.visible = dots.material.opacity > 0.02;
        wire.show(track(T, [[6, 0], [6.32, 1], [6.38, 1], [6.8, 0]]));
        const pale = track(T, [[2, 0], [2.7, 1.15], [6.55, 1.15], [6.95, 0]]), dead = track(T, [[2.45, 0], [3.9, 0.52], [5.9, 0.62], [6.5, 0.64]]), wave = 0.5 + 0.5 * Math.sin(clock * 2.2), tone = C();
        const key = `${q(pale)}/${q(dead)}/${q(wave, 14)}`;
        for (const patch of patches) patch.set(key, d => {
          const hurt = smooth((pale - d.s) / 0.14), gone = smooth((dead - d.s) / 0.1);
          tone.copy(VIOLET).lerp(CORE, gone);
          return rgba(tone, Math.max(hurt * (0.62 + 0.14 * wave), gone * 0.92) * smooth((1.1 - d.s) / 0.1));
        });
        if (arm) { const angle = track(T, [[3.9, 0], [4.25, -1.25], [4.42, -1.25], [4.72, -0.12], [5, 0]]); if (angle !== last) { arm.set([angle]); last = angle; } }
      },
      gate: item => (item === carotid ? 0.45 + 0.55 * open(now) : 1),
      cut: { normal: V(0, -1, 0), point: core.clone().add(V(0, 0.012, 0)) },
      poses: { cut: { at: core.clone().lerp(brain.getCenter(V()), 0.6), radius: 0.095, view: [0.45, 1, 0.12] }, brain: { box: brain, view: [1, 0.18, 0.35] }, path: { box: new THREE.Box3().setFromPoints([...line, core]).expandByScalar(0.03), view: [0.9, 0.08, 0.7] }, core: { at: core, radius: 0.075, view: [1, 0.2, 0.3] }, body: { box: limb.clone().union(brain), view: [0.12, 0.05, 1] } },
      camera: [[0, 'brain'], [0.75, 'brain'], [1.15, 'path'], [1.85, 'path'], [2.3, 'core'], [3.7, 'core'], [4.1, 'body'], [4.95, 'body'], [5.4, 'brain'], [5.9, 'path'], [6.75, 'path'], [6.98, 'brain']],
    };
  },

  // T : 0 intact, 1 choc, 2 hematome, 3 reduction, 4 cal mou, 5 cal osseux, 6 remodelage.
  fracture({ find, add }) {
    const [bone] = find(p => p.en === 'right tibia'), { min, max } = bone.box, height = max.y - min.y, level = min.y + height * 0.42;
    const fine = refine(bone.mesh.geometry, 0.0035, v => Math.abs(v.y - level) < 0.075), ring = fine.at.filter(p => Math.abs(p.y - level) < 0.006), pivot = new THREE.Box3().setFromPoints(ring).getCenter(V());
    const side = p => p.y - level - (p.x - pivot.x) * 0.75 - Math.sin(p.z * 420) * 0.0016 - Math.sin(p.x * 610 + 1) * 0.0012;
    // Tout le tibia, sur un maillage affine pres du trait ; chaque triangle va dans un seul des deux fragments.
    const whole = refine(bone.mesh.geometry, 0.0035, () => true, 60000), marrow = solid('#b8433a', 0.3, { side: THREE.DoubleSide }), half = up => {
      const list = whole.tris.filter(f => side(whole.at[f[0]].clone().add(whole.at[f[1]]).add(whole.at[f[2]]).divideScalar(3)) > 0 === up), id = new Map(), p = [];
      const index = list.flatMap(f => f.map(i => { if (!id.has(i)) id.set(i, p.push(whole.at[i].clone().sub(pivot)) - 1); return id.get(i); })), geometry = new THREE.BufferGeometry(), body = index.length;
      // Tranche fermee : sans elle, le fragment serait un tube vide.
      const open = new Map(), lid = [];
      for (let k = 0; k < body; k += 3) for (let e = 0; e < 3; e++) { const a = index[k + e], b = index[k + (e + 1) % 3], key = Math.min(a, b) * 1e6 + Math.max(a, b); open.has(key) ? open.delete(key) : open.set(key, [a, b]); }
      for (const [a, b] of open.values()) if (Math.abs(p[a].y) < 0.03) lid.push([a, b]);
      const heart = p.push(lid.reduce((s, [a]) => s.add(p[a]), V()).divideScalar(lid.length || 1)) - 1;
      index.push(...lid.flatMap(([a, b]) => [b, a, heart]));
      geometry.setFromPoints(p); geometry.setIndex(index); geometry.computeVertexNormals();
      geometry.addGroup(0, body, 0); geometry.addGroup(body, index.length - body, 1);
      const mesh = add(new THREE.Mesh(geometry, [bone.mesh.material, marrow])); mesh.position.copy(pivot); mesh.userData.fragment = true;
      return mesh;
    };
    const upper = half(true), lower = half(false), info = v => { const d = side(v); return Math.abs(d) < 0.045 ? { d, s: Math.abs(d) / 0.045 } : null; };
    const sleeve = new Patch(bone, info, { edge: 0.003, glow: 0.12 }), drops = add(new THREE.InstancedMesh(new THREE.SphereGeometry(0.0012, 8, 6), solid('#d01020', 0.6), 70)), ringMesh = add(new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 8, 80), new THREE.MeshBasicMaterial({ color: '#d8a868', transparent: true })));
    sleeve.mesh.material.depthWrite = false; add(sleeve.mesh); ringMesh.rotation.x = Math.PI / 2; ringMesh.renderOrder = 7; drops.renderOrder = 6; drops.frustumCulled = false;
    const rand = random(7), seeds = Array.from({ length: 70 }, () => { const p = ring[Math.floor(rand() * ring.length)], out = p.clone().sub(pivot).setY(0).normalize(); return { p, out, delay: rand(), far: 0.006 + rand() * 0.016, fall: rand() * 0.02 }; }), m = new THREE.Matrix4(), v = V(), one = V(1, 1, 1), still = new THREE.Quaternion();
    return {
      update(T) {
        const hit = T < 1 ? 0 : clamp((T - 1.1) / 0.14), knock = T < 1.1 ? 0 : hit * (1 + 0.35 * Math.sin((T - 1.1) * 55) * Math.exp(-(T - 1.1) * 9)), gap = T < 3 ? knock : track(T, [[3.1, 1], [3.85, 0]]), split = T > 1.1 && T < 6.6;
        bone.mesh.visible = !split;
        for (const mesh of [upper, lower]) { mesh.visible = split; mesh.material = [bone.mesh.material, marrow]; mesh.renderOrder = bone.mesh.renderOrder; }
        lower.position.copy(pivot).add(V(-0.019, -0.008, -0.006).multiplyScalar(gap)); lower.rotation.set(0.05 * gap, 0, 0.11 * gap);
        const flash = T > 1.08 && T < 1.5 ? 1 - (T - 1.08) / 0.42 : 0; ringMesh.visible = flash > 0; ringMesh.position.copy(pivot); ringMesh.scale.setScalar(0.02 + (1 - flash) * 0.09); ringMesh.material.opacity = flash * 0.8;
        const bleed = track(T, [[1.35, 0], [2.6, 1], [3.3, 1], [4, 0]]);
        drops.visible = bleed > 0.01;
        seeds.forEach((s, i) => { const t = clamp((T - 1.3 - s.delay * 0.9) / 0.5), k = bleed * smooth(t * 3) * (1 - 0.6 * smooth((T - 2.9) / 0.9)); v.copy(s.p).addScaledVector(s.out, s.far * smooth(t)).add(V(0, -s.fall * t * t, 0)); drops.setMatrixAt(i, m.compose(v, still, one.clone().multiplyScalar(Math.max(0.001, k)))); });
        drops.instanceMatrix.needsUpdate = true;
        // Hematome, puis cal : il pousse depuis les bords vers le trait, durcit, et le surplus s'efface.
        const blood = track(T, [[1.5, 0], [2.7, 1], [3.9, 0.8], [4.6, 0]]), soft = track(T, [[4, 0], [4.9, 1.25]]), hard = track(T, [[5, 0], [5.9, 1.25]]), trim = track(T, [[6.05, 0], [6.95, 1]]), tone = C(), BONE = C('#9c7434'), GEL = C('#1f7fa8');
        sleeve.set([blood, soft, hard, trim, q(gap, 60)].map(x => q(x)).join('/'), d => {
          const b = blood * Math.exp(-((d.s / 0.42) ** 2)), arrive = 1 - d.s, grown = smooth((soft - arrive * 0.95) / 0.25) * smooth((0.85 - d.s) / 0.3), firm = smooth((hard - arrive * 0.95) / 0.25);
          tone.copy(RED).lerp(GEL, clamp(grown * 1.4)).lerp(BONE, firm);
          return rgba(tone, Math.max(b * 0.85, grown * mix(0.75, 0.95, firm)) * (1 - 0.75 * trim));
        }, d => { const b = blood * Math.exp(-((d.s / 0.42) ** 2)) * 0.0085, grown = smooth((soft - (1 - d.s) * 0.95) / 0.25) * Math.exp(-((d.s / 0.5) ** 2)) * 0.0095; return Math.max(b, grown) * (1 - 0.88 * trim); },
        (p, d) => { if (d && d.d < 0) p.addScaledVector(V(-0.019, -0.008, -0.006), gap * smooth(-d.d / 0.01 + 0.4)); });
      },
      poses: { cut: { at: pivot, radius: 0.055, view: [-0.25, 0.06, 1] }, leg: { box: bone.box, view: [-0.5, 0.06, 1] }, site: { at: pivot, radius: 0.055, view: [-0.45, 0.08, 1] } },
      cut: { normal: V(0.25, 0, -1).normalize(), point: pivot.clone() },
      camera: [[0, 'leg'], [0.85, 'leg'], [1.05, 'site'], [6.2, 'site'], [6.9, 'leg']],
    };
  },

  // T : 0 sain, 1 formation, 2 migration, 3 blocage, 4 dilatation, 5 fragmentation, 6 elimination.
  calcul({ find, add, dispose }) {
    const [ureter] = find(p => p.en === 'right ureter'), kidneys = find(p => p.cat === 12 && /right/.test(p.en)), box = boxOf(kidneys), centre = box.getCenter(V());
    const { line } = spine(ureter, topOf(ureter)), inside = line[0].clone().lerp(centre, 0.45), step = Math.ceil(line.length / 30), curve = new THREE.CatmullRomCurve3([inside, ...line.filter((_, i) => i === line.length - 1 || (i % step === 0 && line.length - 1 - i >= step))], false, 'centripetal');
    const long = curve.getLength(), END = 0.965, samples = Array.from({ length: 121 }, (_, i) => curve.getPointAt(i / 120)), along = v => { let best = 0, gap = Infinity; samples.forEach((p, i) => { const d = p.distanceToSquared(v); if (d < gap) { gap = d; best = i; } }); return best / 120; };
    const tube = new Warp([ureter], v => { const s = along(v); return { s, axis: curve.getPointAt(clamp(s)) }; });
    dispose(() => tube.restore());
    const urine = new Patch(ureter, v => ({ s: along(v), axis: curve.getPointAt(clamp(along(v))) }), { edge: 0.004, glow: 0.1 }), stone = add(lump('#ffd9a0', 0.0042, 0.45)), spark = add(lump('#7fb8e8', 0.0045, 0, 2)), rand = random(11);
    add(urine.mesh); Object.assign(spark.material, { transparent: true, emissiveIntensity: 0.8 });
    const bits = Array.from({ length: 7 }, () => { const mesh = add(lump('#ffd9a0', 0.0013 + rand() * 0.0008, 0.5, 1)); return { mesh, late: rand() * 0.25, off: V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.004) }; });
    const fibre = hose(Array.from({ length: 14 }, (_, i) => curve.getPointAt(mix(1, END + 0.008, i / 13))), 0.0006); add(fibre.mesh);
    // Descente par a-coups : chaque contraction de l'uretere pousse le calcul un peu plus loin.
    const steps = T => { const x = clamp((T - 2.08) / 0.88) * 6, n = Math.floor(x); return Math.min(1, (n + smooth((x - n) / 0.55)) / 6); };
    const open = T => track(T, [[2, 1], [2.9, 0.5], [3.3, 0], [5.8, 0], [6.3, 1]]);
    let now = 0;
    return {
      update(T, clock) {
        now = T;
        const born = track(T, [[1.05, 0], [1.95, 1]]), t = T < 2 ? 0 : mix(0.02, END, steps(T)), broken = clamp((T - 5.45) / 0.35);
        stone.visible = born > 0.02 && T < 5.7; stone.scale.setScalar(Math.max(0.001, born * (1 - smooth(broken * 1.4)))); curve.getPointAt(t, stone.position); stone.rotation.set(clock * 0.25 + t * 9, t * 14, 0);
        fibre.show(track(T, [[5.02, 0], [5.3, 1], [5.85, 1], [6, 0]]));
        const zap = T > 5.32 && T < 5.78 ? (0.5 + 0.5 * Math.sin(clock * 34)) : 0; spark.visible = zap > 0.05; spark.material.opacity = zap * 0.5; curve.getPointAt(END, spark.position);
        bits.forEach(({ mesh, late, off }) => { const go = clamp((T - 6.05 - late) / 0.6); mesh.visible = T > 5.5 && go < 1; curve.getPointAt(clamp(mix(END, 1, go)), mesh.position).addScaledVector(off, smooth(broken) * (1 - go)); mesh.position.y -= go * go * 0.02; mesh.scale.setScalar(1 - smooth((go - 0.7) / 0.3) * 0.99); });
        const swell = track(T, [[3.1, 0], [3.9, 0.45], [4.9, 1], [5.9, 1], [6.8, 0]]), effort = track(T, [[1.9, 1], [2.1, 1.8], [3.9, 2.2], [4.8, 0.7], [6.2, 0.7], [6.8, 1]]);
        const wave = d => { const ph = d.s * 3 - clock * 0.42, k = ph - Math.floor(ph); return Math.exp(-(((k - 0.5) / 0.09) ** 2)); }, above = d => smooth((END + 0.01 - d.s) / 0.05), thick = d => 1 + 1.15 * swell * above(d) - 0.2 * effort * wave(d) * (1 - 0.5 * swell);
        const move = (v, d) => v.sub(d.axis).multiplyScalar(Math.max(0.45, thick(d))).add(d.axis), key = `${q(clock, 24)}/${q(swell)}/${q(effort, 30)}`;
        tube.set(key, move);
        const amber = C('#d9780f');
        urine.set(key, d => rgba(amber, 0.75 * swell * above(d)), null, move);
        for (const item of kidneys) place(item, 1 + 0.085 * swell, centre);
      },
      gate: item => (item === ureter ? open(now) : 1),
      poses: { all: { box: boxOf([...kidneys, ureter]), view: [-0.15, 0.05, 1] }, kidney: { box, view: [-0.2, 0.08, 1] }, low: { at: curve.getPointAt(END), radius: 0.032, view: [-0.25, 0.12, 1] } },
      camera: [[0, 'all'], [0.8, 'all'], [1.15, 'kidney'], [1.9, 'kidney'], [2.2, 'all'], [2.8, 'all'], [3.1, 'low'], [3.8, 'low'], [4.2, 'all'], [4.9, 'all'], [5.2, 'low'], [6.2, 'low'], [6.6, 'all']],
    };
  },

  // T : 0 sain, 1 breche, 2 affaissement, 3 drain, 4 retour. Cote droit.
  pneumothorax({ find, add }) {
    const lungs = find(p => p.cat === 11), right = lungs.filter(i => i.center.x < 0), left = lungs.filter(i => i.center.x >= 0), ribs = find(p => p.layer === 2 && / rib( \d+)?$/.test(p.en)), box = boxOf(right), hilum = V(mix(box.max.x, box.min.x, 0.14), mix(box.min.y, box.max.y, 0.52), mix(box.min.z, box.max.z, 0.45));
    const [diaphragm] = find(p => p.en === 'diaphragm'), skinPoints = right.flatMap(i => cloud(i.mesh.geometry, 5)), outer = skinPoints.filter(p => p.x < hilum.x - 0.02);
    const hole = outer.reduce((a, b) => (Math.abs(b.y - mix(box.min.y, box.max.y, 0.8)) * 2 + b.x < Math.abs(a.y - mix(box.min.y, box.max.y, 0.8)) * 2 + a.x ? b : a)).clone(), port = outer.reduce((a, b) => (Math.abs(b.y - mix(box.min.y, box.max.y, 0.42)) * 2 + b.x < Math.abs(a.y - mix(box.min.y, box.max.y, 0.42)) * 2 + a.x ? b : a)).clone();
    const rand = random(5), air = Array.from({ length: 260 }, () => ({ p: outer[Math.floor(rand() * outer.length)], k: rand(), late: rand() })), dots = add(new THREE.InstancedMesh(new THREE.SphereGeometry(0.0016, 8, 6), new THREE.MeshBasicMaterial({ color: '#9fe4ff', transparent: true, opacity: 0.75 }), air.length)), m = new THREE.Matrix4(), v = V(), still = new THREE.Quaternion();
    dots.renderOrder = 6; dots.frustumCulled = false;
    const mark = add(lump('#ff5a3a', 0.004, 0.2)), tube = hose([port.clone().add(V(-0.03, -0.1, 0.14)), port.clone().add(V(-0.02, -0.03, 0.05)), port.clone(), V(mix(port.x, box.min.x, 0.4) + 0.012, mix(port.y, box.max.y, 0.5), port.z), V(mix(box.min.x, hilum.x, 0.42), mix(port.y, box.max.y, 0.78), port.z - 0.01)], 0.0026);
    // Le poumon affaisse est voile d'une teinte : en verre, il se perdrait derriere les cotes.
    const veils = right.map(item => { const patch = new Patch(item, () => ({}), { edge: 0.05, glow: 0.2 }); add(patch.mesh); return patch; }), PINK = C('#b0406e');
    add(tube.mesh); Object.assign(tube.mesh.material, { transparent: true, opacity: 0.85 });
    let now = 0;
    return {
      update(T, clock) {
        now = T;
        const breath = 0.5 - 0.5 * Math.cos(clock / 4.2 * Math.PI * 2), fall = track(T, [[1.35, 0], [2.85, 1], [3.45, 1], [4.75, 0]]), size = 1 - 0.46 * fall;
        for (const item of left) place(item, [1 + 0.055 * breath, 1 + 0.06 * breath, 1 + 0.07 * breath], V(-hilum.x, hilum.y, hilum.z));
        for (const item of right) place(item, [size * (1 + 0.055 * breath * (1 - fall)), size * (1 + 0.06 * breath * (1 - fall)), size * (1 + 0.07 * breath * (1 - fall))], hilum);
        for (const patch of veils) patch.set(`${q(fall)}/${q(breath, 60)}`, () => rgba(PINK, 0.42 * fall), null, v => { const k = 1 + 0.06 * breath * (1 - fall); v.sub(hilum).multiplyScalar(size * k).add(hilum); });
        for (const item of ribs) place(item, 1, V(), V(item.center.x * 0.045 * breath, 0.005 * breath, Math.max(0, item.center.z + 0.02) * 0.05 * breath));
        if (diaphragm) place(diaphragm, [1, 1 - 0.09 * breath, 1], V(0, diaphragm.box.min.y, 0));
        const flash = track(T, [[0.98, 0], [1.15, 1], [3.6, 1], [4.2, 0]]);
        mark.visible = flash > 0.02; mark.scale.setScalar(Math.max(0.01, flash * (0.75 + 0.25 * Math.sin(clock * 5)))); mark.position.copy(hole).sub(hilum).multiplyScalar(size).add(hilum);
        tube.show(track(T, [[2.98, 0], [3.4, 1], [4.8, 1], [4.98, 0]]));
        const fill = track(T, [[1.2, 0], [2.7, 1], [3.45, 1], [4.6, 0]]), leave = T > 3.4;
        dots.visible = fill > 0.01;
        air.forEach((a, i) => {
          const there = smooth((fill - a.late * 0.92) / 0.08), k = 0.12 + 0.8 * a.k, inner = v.copy(a.p).sub(hilum).multiplyScalar(size).add(hilum).clone();
          v.copy(inner).lerp(a.p, k); v.y += Math.sin(clock * 0.8 + i) * 0.0016;
          // L'air arrive par la breche, repart par le drain.
          v.lerp(leave ? port : mark.position, 1 - there);
          dots.setMatrixAt(i, m.compose(v, still, V(1, 1, 1).multiplyScalar(Math.max(0.001, there > 0.02 && fall > 0.02 ? 0.5 + 0.5 * there : 0.001))));
        });
        dots.instanceMatrix.needsUpdate = true;
      },
      gate: (item, p) => (p.x < -0.012 && p.y < hilum.y + 0.03 ? 1 - 0.75 * track(now, [[1.35, 0], [2.85, 1], [3.45, 1], [4.75, 0]]) : 1),
      cut: { normal: V(0, 0, -1), point: hilum.clone().add(V(0, 0, 0.005)) },
      poses: { cut: { box: boxOf(lungs), view: [-0.12, 0.05, 1] }, chest: { box: boxOf(lungs), view: [-0.25, 0.05, 1] }, hole: { at: hole.clone().lerp(hilum, 0.25), radius: 0.075, view: [-0.75, 0.15, 1] }, side: { box, view: [-0.7, 0.08, 1] } },
      camera: [[0, 'chest'], [0.8, 'chest'], [1.15, 'hole'], [1.6, 'hole'], [2.1, 'chest'], [2.9, 'chest'], [3.3, 'side'], [4.1, 'side'], [4.7, 'chest']],
    };
  },

  // T : 0 sain, 1 declencheur, 2 crise, 3 air piege, 4 traitement.
  asthme({ find, add, dispose }) {
    const lungs = find(p => p.cat === 11), tubes = find(p => p.layer === 6 && p.cat !== 11 && /bronch/.test(p.en)), box = boxOf(lungs), [trachea] = find(p => p.en === 'trachea'), carina = bottomOf(trachea);
    const nodes = tubes.map(item => centreTree(item.mesh.geometry.attributes.position.array, item.mesh.geometry.index.array, carina)), byItem = new Map(tubes.map((t, i) => [t, nodes[i]]));
    // Le retrecissement grandit vers la peripherie : la trachee et les bronches souches bougent peu.
    const info = (v, item) => { const list = byItem.get(item); let best = list[0], gap = Infinity; for (const n of list) { const d = n.at.distanceToSquared(v); if (d < gap) { gap = d; best = n; } } return { axis: best.at, w: smooth((best.at.distanceTo(carina) - 0.015) / 0.05) }; };
    const pipes = new Warp(tubes, info), patches = tubes.map(item => { const patch = new Patch(item, v => info(v, item), { edge: 0.02, lift: 2e-4 }); add(patch.mesh); return patch; });
    dispose(() => pipes.restore());
    const deep = nodes.flat().filter(n => n.radius > 0.0008 && n.at.distanceTo(carina) > 0.035), rand = random(3), spots = Array.from({ length: 46 }, () => deep[Math.floor(rand() * deep.length)]), mucus = add(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), solid('#c8d66a', 0.4, { transparent: true, opacity: 0.85 }), spots.length)), m = new THREE.Matrix4(), still = new THREE.Quaternion();
    mucus.renderOrder = 6; mucus.frustumCulled = false;
    const grains = Array.from({ length: 60 }, () => ({ x: rand() - 0.5, z: rand() - 0.5, late: rand() })), top = topOf(trachea), pollen = add(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.0013, 1), solid('#ffd23c', 0.9), grains.length));
    pollen.renderOrder = 6; pollen.frustumCulled = false;
    const tight = T => track(T, [[1.3, 0], [2.7, 1], [4.1, 1], [4.9, 0.08]]);
    let now = 0;
    return {
      update(T, clock) {
        now = T;
        const k = tight(T), trapped = track(T, [[2.6, 0], [3.7, 1], [4.2, 1], [4.95, 0]]), slow = 1 - 0.35 * k, t = (clock / (4.2 * (1 + 0.15 * k))) % 1, inhale = t < 0.4 * slow ? smooth(t / (0.4 * slow)) : 1 - smooth((t - 0.4 * slow) / (1 - 0.4 * slow)), air = mix(inhale, 0.55 + 0.45 * inhale, trapped);
        for (const item of lungs) place(item, [1 + 0.055 * air + 0.03 * trapped, 1 + 0.06 * air + 0.05 * trapped, 1 + 0.07 * air + 0.03 * trapped], V(item.center.x > 0 ? 0.02 : -0.02, box.max.y - 0.04, carina.z));
        const spasm = k * (1 + 0.06 * Math.sin(clock * 6)), key = `${q(spasm, 120)}`, move = (v, d) => v.sub(d.axis).multiplyScalar(1 - 0.5 * spasm * d.w).add(d.axis), hot = C('#ff4630');
        pipes.set(key, move);
        for (const patch of patches) patch.set(key, d => rgba(hot, 0.7 * k * d.w), null, move);
        const plug = track(T, [[2.1, 0], [3, 1], [4.3, 1], [4.98, 0.15]]);
        mucus.visible = plug > 0.02; spots.forEach((n, i) => mucus.setMatrixAt(i, m.compose(n.at, still, V(1, 1, 1).multiplyScalar(Math.max(1e-4, n.radius * 0.55 * smooth(plug * 1.6 - i / spots.length * 0.6)))))); mucus.instanceMatrix.needsUpdate = true;
        pollen.visible = T > 0.95 && T < 2; grains.forEach((g, i) => { const f = clamp((T - 1 - g.late * 0.45) / 0.5), y = mix(top.y + 0.05, carina.y - 0.01, f); pollen.setMatrixAt(i, m.compose(V(top.x + g.x * mix(0.05, 0.012, f), y, mix(top.z, carina.z, f) + g.z * mix(0.05, 0.012, f)), still, V(1, 1, 1).multiplyScalar(f > 0 && f < 1 ? 1 : 1e-3))); }); pollen.instanceMatrix.needsUpdate = true;
      },
      gate: (item, p) => (p.y < carina.y ? 1 - 0.8 * tight(now) : 1 - 0.5 * tight(now)),
      poses: { chest: { box, view: [0.2, 0.05, 1] }, tree: { box: boxOf(tubes), view: [-0.2, 0.05, 1] }, close: { at: deep.reduce((a, b) => (b.at.x < a.at.x ? b : a)).at.clone().lerp(carina, 0.35), radius: 0.04, view: [-0.2, 0.05, 1] } },
      camera: [[0, 'chest'], [0.8, 'chest'], [1.2, 'tree'], [1.9, 'tree'], [2.3, 'close'], [2.9, 'close'], [3.3, 'chest'], [3.95, 'chest'], [4.3, 'close'], [4.8, 'chest']],
    };
  },
};

// Prepare un cas ; rend de quoi le dessiner a tout instant, puis tout remettre en etat.
export function createCase(id, viewer, parts) {
  const made = [], undo = [];
  const own = mesh => mesh.traverse(o => { o.raycast = () => {}; if (o.material) for (const m of [o.material].flat()) m.clippingPlanes = viewer.planes; });
  const scene = CASES[id]({
    viewer, parts, left: p => /gauche/.test(p.fr || ''),
    find: test => viewer.parts.filter((item, i) => item && test(parts[i])),
    add: mesh => { viewer.scene.add(mesh); own(mesh); made.push(mesh); return mesh; },
    dispose: fn => undo.push(fn),
  });
  for (const mesh of made) own(mesh);
  const section = on => { for (const mesh of made) mesh.traverse(o => { if (o.userData.section) o.visible = on; }); };
  return { ...scene, section, dispose() { for (const fn of undo) fn(); for (const mesh of made) { mesh.removeFromParent(); mesh.traverse(o => o.geometry?.dispose()); } } };
}
