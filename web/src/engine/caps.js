// Sections pleines : pour chaque piece fermee que le plan traverse, un rectangle pose dans le plan n'est peint que la ou
// l'on est a l'interieur de la piece. On le sait en comptant, par pixel, les faces arriere et avant (tampon de stencil).
// La ou deux pieces du modele se chevauchent, la plus dure l'emporte : l'os n'est plus mange par le muscle voisin.
import * as THREE from 'three';
import { CAP_SHADER, RANK } from './materials.js';

const counter = (side, op) => new THREE.MeshBasicMaterial({
  side, colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc,
  stencilFail: op, stencilZFail: op, stencilZPass: op,
});

const view = new THREE.Vector4(), eq = new THREE.Vector4(), clip = new THREE.Matrix4();

export class Caps {
  constructor(viewer) {
    this.viewer = viewer;
    this.group = new THREE.Group();
    this.group.name = 'caps';
    this.entries = new Map();
    this.depth = new THREE.Vector3();
    this.back = counter(THREE.BackSide, THREE.IncrementWrapStencilOp);
    this.front = counter(THREE.FrontSide, THREE.DecrementWrapStencilOp);
    this.back.clippingPlanes = this.front.clippingPlanes = viewer.planes;
    viewer.scene.add(this.group);
  }

  entry(item) {
    let entry = this.entries.get(item);
    if (entry) return entry;
    const part = this.viewer.meta.parts[item.index], { uniforms } = item.solid.userData, quad = new THREE.BufferGeometry();
    quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    const rank = RANK[part.cat] ?? 3;
    const face = new THREE.Mesh(quad, new THREE.ShaderMaterial({
      ...CAP_SHADER, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uCapColor: uniforms.uCapColor, uAxis: uniforms.uAxis, uCut: uniforms.uCut, uSelected: uniforms.uSelected, uHover: uniforms.uHover, uShift: { value: item.mesh.position }, uNormal: { value: this.viewer.plane.normal }, uPlaneDepth: { value: this.depth } },
      stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc,
      stencilFail: THREE.ZeroStencilOp, stencilZFail: THREE.ZeroStencilOp, stencilZPass: THREE.ZeroStencilOp,
    }));
    const counts = [this.back, this.front].map(material => {
      const mesh = new THREE.Mesh(item.mesh.geometry, material);
      mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
      mesh.matrixWorld = item.mesh.matrixWorld;
      return mesh;
    });
    for (const mesh of [...counts, face]) { mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; }
    face.onBeforeRender = (renderer, scene, camera) => this.setDepth(renderer, camera);
    entry = { item, rank, face, counts, all: [...counts, face] };
    this.group.add(...entry.all);
    this.entries.set(item, entry);
    return entry;
  }

  // Le plan de coupe vu par la camera : profondeur = a x + b y + c, x et y en pixels.
  setDepth(renderer, camera) {
    renderer.getCurrentViewport(view);
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert().transpose();
    const { normal, constant } = this.viewer.plane;
    eq.set(normal.x, normal.y, normal.z, constant).applyMatrix4(clip);
    const steep = Math.abs(eq.z) < 1e-9 ? 1e-9 : eq.z, a = -eq.x / steep, b = -eq.y / steep, c = -eq.w / steep;
    // Un souffle devant la tranche des surfaces coupees.
    this.depth.set(a / view.z, b / view.w, 0.5 * (c - a - b + 1) - a * view.x / view.z - b * view.y / view.w - 6e-7);
  }

  // Avant chaque dessin : quelles pieces le plan traverse, et ou poser leur rectangle.
  update() {
    const { viewer } = this, { plane } = viewer, on = viewer.cutting && viewer.style === 'classic' && !viewer.flat;
    this.group.visible = on;
    if (!on) return;
    const { normal } = plane, u = new THREE.Vector3(1, 0, 0);
    if (Math.abs(normal.x) > 0.8) u.set(0, 1, 0);
    u.addScaledVector(normal, -u.dot(normal)).normalize();
    const v = new THREE.Vector3().crossVectors(normal, u), origin = plane.coplanarPoint(new THREE.Vector3()), box = new THREE.Box3(), p = new THREE.Vector3();
    // La plus dure en dernier : a profondeur egale, la derniere dessinee reste.
    const rankOf = item => RANK[viewer.meta.parts[item.index].cat] ?? 3;
    const sorted = viewer.parts.filter(Boolean).sort((a, b) => rankOf(a) - rankOf(b) || a.index - b.index);
    let order = 0.5;
    for (const item of sorted) {
      const wanted = item.mesh.visible && !item.ghost && viewer.meta.parts[item.index].mesh.closed && item.solid.userData.uniforms.uCut
        // Une animation qui remplace la geometrie d'une piece peut l'ouvrir : pas de section pleine pour elle.
        && (!item.base || item.mesh.geometry === item.base) && box.copy(item.box).translate(item.mesh.position).intersectsPlane(plane);
      const known = this.entries.get(item);
      if (!wanted) { if (known) for (const mesh of known.all) mesh.visible = false; continue; }
      const { face, counts, all } = known || this.entry(item);
      let u1 = Infinity, u2 = -Infinity, v1 = Infinity, v2 = -Infinity;
      for (let i = 0; i < 8; i++) {
        p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(origin);
        const a = p.dot(u), b = p.dot(v);
        u1 = Math.min(u1, a); u2 = Math.max(u2, a); v1 = Math.min(v1, b); v2 = Math.max(v2, b);
      }
      const { position } = face.geometry.attributes, pad = 0.0005;
      [[u1 - pad, v1 - pad], [u2 + pad, v1 - pad], [u2 + pad, v2 + pad], [u1 - pad, v2 + pad]].forEach(([a, b], n) => {
        p.copy(origin).addScaledVector(u, a).addScaledVector(v, b);
        position.setXYZ(n, p.x, p.y, p.z);
      });
      position.needsUpdate = true;
      const geometry = item.low?.[0] || item.mesh.geometry;
      for (const mesh of all) { mesh.visible = true; mesh.renderOrder = order; }
      face.renderOrder = order + 0.0004;
      for (const mesh of counts) mesh.geometry = geometry;
      order += 0.001;
    }
    this.count = Math.round((order - 0.5) * 1000);
  }

  dispose() {
    for (const { face } of this.entries.values()) { face.geometry.dispose(); face.material.dispose(); }
    this.entries.clear();
    this.group.clear();
  }
}
