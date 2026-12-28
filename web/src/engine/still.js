// "Studio photo" : quand la vue est immobile, l'image s'affine en additionnant des rendus eclaires chacun depuis une
// direction un peu differente. On obtient des ombres douces et un lissage fin, sans rien couter pendant les mouvements.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const SAMPLES = 40;
const KEY = new THREE.Vector3(-1.2, 1.3, 1.4).normalize();
// Suite bien repartie (Halton) : peu d'images suffisent.
const halton = (i, base) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / base)) { f /= base; r += f * (i % base); } return r; };

export class Still {
  constructor(viewer) {
    this.viewer = viewer;
    this.count = 0;
    this.limit = SAMPLES;
    const target = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, stencilBuffer: true });
    this.sample = target();
    this.total = target();
    this.sun = new THREE.DirectionalLight('#fff4e6', 0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.visible = false;
    viewer.scene.add(this.sun, this.sun.target);
    viewer.renderer.shadowMap.enabled = true;
    viewer.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.add = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { map: { value: null } }, depthTest: false, depthWrite: false, transparent: true, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      // Valeurs bornees : un seul pixel invalide resterait dans toute la somme.
      fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() { vec4 c = texture2D(map, vUv); gl_FragColor = clamp(c, 0.0, 40.0); }',
    }));
    this.show = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, uCount: { value: 1 } }, depthTest: false, depthWrite: false, transparent: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */`
        uniform sampler2D map; uniform float uCount; varying vec2 vUv;
        void main() {
          vec4 sum = texture2D(map, vUv) / uCount;
          gl_FragColor = vec4(sum.rgb / max(sum.a, 1e-4), sum.a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb *= gl_FragColor.a;
        }`,
    }));
  }

  reset() { this.count = 0; }

  begin() {
    const { viewer, sample, total } = this, size = viewer.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (sample.width !== size.x || sample.height !== size.y) { sample.setSize(size.x, size.y); total.setSize(size.x, size.y); }
    for (const item of viewer.parts) {
      if (!item) continue;
      item.mesh.castShadow = !item.ghost && !item.mesh.material.transparent;
      item.mesh.receiveShadow = true;
    }
    const box = viewer.visibleBox(), sphere = box.getBoundingSphere(new THREE.Sphere());
    // Les ombres couvrent ce que voit la camera ; la profondeur couvre tout le modele, qui peut projeter la sienne.
    const { camera, controls } = viewer, far = camera.position.distanceTo(controls.target);
    // Mise au point sur ce qui est au milieu de l'image, sinon sur le point autour duquel on tourne.
    this.focus = 0;
    if (viewer.aperture) {
      viewer.raycaster.setFromCamera(new THREE.Vector2(viewer.inset?.x ? -viewer.inset.x : 0, viewer.inset?.y || 0), camera);
      this.focus = viewer.firstHit()?.distance || far;
    }
    this.limit = this.focus ? 96 : SAMPLES;
    this.radius = Math.max(0.01, Math.min(sphere.radius, far * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 2.1));
    this.middle = this.radius < sphere.radius ? controls.target.clone() : sphere.center.clone();
    this.depth = sphere.radius + this.middle.distanceTo(sphere.center);
    viewer.renderer.setRenderTarget(total);
    viewer.renderer.clear();
    viewer.renderer.setRenderTarget(null);
  }

  // Ajoute une image a la somme. Renvoie vrai tant qu'il en reste a faire.
  step() {
    const { viewer, sun, sample, total } = this, { renderer, scene, camera } = viewer;
    if (!this.count) this.begin();
    const i = this.count + 1, u = halton(i, 2), v = halton(i, 3), soft = i % 2 === 0;
    // Une image sur deux : lampe principale etendue ; les autres : lumiere du ciel, tout autour.
    const toward = new THREE.Vector3();
    if (soft) toward.copy(viewer.sunDir || KEY).add(new THREE.Vector3(u - 0.5, v - 0.5, halton(i, 5) - 0.5).multiplyScalar(0.55));
    else { const r = Math.sqrt(u), a = v * Math.PI * 2; toward.set(r * Math.cos(a), r * Math.sin(a) + 0.35, Math.sqrt(1 - u) + 0.15); }
    toward.normalize().applyQuaternion(camera.quaternion);
    sun.target.position.copy(this.middle);
    sun.position.copy(this.middle).addScaledVector(toward, this.depth + 0.05);
    const view = sun.shadow.camera;
    Object.assign(view, { left: -this.radius, right: this.radius, top: this.radius, bottom: -this.radius, near: 0.01, far: this.depth * 2 + 0.1 });
    view.updateProjectionMatrix();
    sun.shadow.normalBias = this.radius / 1024 * 1.6;
    sun.shadow.bias = -0.0004;
    sun.intensity = (soft ? 5.6 : 3.8) * (viewer.light?.still ?? 1);

    const size = renderer.getSize(new THREE.Vector2()), environment = scene.environmentIntensity, [key, fill] = viewer.lamps;
    const before = [key.intensity, fill.intensity];
    sun.visible = true;
    key.intensity = 0;
    key.shadow.autoUpdate = false; // la lampe eteinte n'a pas a recalculer son ombre
    fill.intensity = before[1] * 0.3;
    scene.environmentIntensity = environment * 0.2;
    // Objectif ouvert : l'oeil se deplace sur un disque, l'image est recalee sur le plan de mise au point ; le reste devient flou.
    const eye = camera.position.clone();
    let dx = halton(i, 5) - 0.5, dy = halton(i, 7) - 0.5;
    if (this.focus) {
      const turn = i * 2.399963, wide = Math.sqrt((i - 0.5) / this.limit) * viewer.aperture * this.focus, u = Math.cos(turn) * wide, v = Math.sin(turn) * wide;
      const full = viewer.framing?.() || size.y, scale = full / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / this.focus;
      camera.position.add(new THREE.Vector3(u, v, 0).applyQuaternion(camera.quaternion));
      dx -= u * scale; dy += v * scale;
    }
    viewer.offset(dx, dy);
    camera.updateMatrixWorld();
    renderer.setRenderTarget(sample);
    renderer.render(scene, camera);
    camera.position.copy(eye);
    camera.updateMatrixWorld();
    viewer.offset();
    [key.intensity, fill.intensity] = before;
    key.shadow.autoUpdate = true;
    scene.environmentIntensity = environment;
    sun.visible = false;

    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(total);
    this.add.material.uniforms.map.value = sample.texture;
    this.add.render(renderer);
    renderer.setRenderTarget(null);
    renderer.autoClear = auto;
    this.count = i;
    return i < this.limit;
  }

  present() {
    this.show.material.uniforms.map.value = this.total.texture;
    this.show.material.uniforms.uCount.value = this.count;
    this.show.render(this.viewer.renderer);
  }
}
