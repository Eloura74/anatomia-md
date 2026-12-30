// Scene 3D : chargement, materiaux, camera, rendu a la demande, selection au clic.
// Le fond est dessine par la page (CSS) : le canevas est transparent, ce qui permet de changer de theme.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { acceleratedRaycast, computeBoundsTree } from 'three-mesh-bvh';
import { decodePart, principalAxis, ready } from './geometry.js';
import { surfaceMaterial, glassMaterial, tissue } from './materials.js';
import { STAGES, turntable } from './stages.js';
import { createShared } from './holo/shared.js';
import { holoMaterial } from './holo/materials.js';
import { createProjector, holoBackdrop } from './holo/projector.js';
import { createPyramid, createAnaglyph } from './projection.js';
import { isSoftware, rendererName } from './gpu.js';
import { Still } from './still.js';
import { Tracer } from './tracer.js';
import { wave } from './effects.js';
import { Caps } from './caps.js';
import { addLevels, thin } from './lod.js';
import { lumenBackdrop, lumenMaterial, skinVeil } from './lumen.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
// Rayons X : opacite relative de chaque systeme (peau, muscles, os, arteres, veines, nerfs, organes, autre, articulations, lymphatique).
const XRAY_WEIGHT = [0.8, 0.9, 5.5, 3, 3, 2, 1.8, 1, 1.2, 1.6];
// Couleurs de l'image exportee quand le rendu n'est pas classique.
const NIGHT = { stops: ['#071f36', '#031020', '#01060e'], credit: 'rgba(190,232,255,0.75)', light: false };

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

// Cede la main au navigateur pour que l'interface reste reactive pendant un long travail.
const breathe = () => new Promise(done => setTimeout(done, 0));
const idle = window.requestIdleCallback || (hook => setTimeout(() => hook({ timeRemaining: () => 8 }), 30));

// Eclairages : place et force des trois lampes (repere de la camera), part de la lumiere d'ambiance, force du soleil de l'image finie.
export const LIGHTS = {
  studio: { label: 'Studio', key: [-1.2, 1.3, 1.4], sun: [-1.2, 1.3, 2.4], fill: [1.6, 0.1, 0.8], back: [0.9, 0.9, -1.6], power: [2.3, 0.7, 1.6], ambient: 1, still: 1 },
  rasante: { label: 'Rasante', key: [-2.4, 0.7, 0.35], sun: [-2.4, 0.8, 0.9], fill: [1.6, -0.4, 0.8], back: [1.2, 0.8, -1.2], power: [3.4, 0.22, 1.1], ambient: 0.5, still: 1.05 },
  contre: { label: 'Contre-jour', key: [-0.9, 1.5, 0.5], sun: [-0.9, 1.7, 1.0], fill: [1.4, 0, 1], back: [0.7, 1.0, -1.5], power: [1.5, 0.35, 6.5], ambient: 0.45, still: 0.55 },
  douce: { label: 'Douce', key: [-0.5, 1.2, 1.8], sun: [-0.5, 1.2, 2.4], fill: [1.4, 0.4, 1.2], back: [0.9, 0.9, -1.6], power: [1.0, 0.8, 0.8], ambient: 1.5, still: 0.85 },
};
const NIGHTLY = new Set(['holo', 'xray', 'lumiere']);

export class Viewer {
  constructor(canvas, meta) {
    this.canvas = canvas;
    this.meta = meta;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    this.renderer.localClippingEnabled = true;
    this.software = isSoftware(rendererName(this.renderer.getContext()));
    this.ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.lift = { value: 0 };
    this.slow = 0;
    this.auto = true;

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
    this.scene.environmentIntensity = 0.42;

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.02, 60);
    this.camera.position.set(0, 0.9, 3.6);
    // Lumieres solidaires de la camera.
    const key = new THREE.DirectionalLight('#fff1e2', 2.3); key.position.set(-1.2, 1.3, 1.4);
    const fill = new THREE.DirectionalLight('#cfe0ff', 0.7); fill.position.set(1.6, 0.1, 0.8);
    const back = new THREE.DirectionalLight('#9fc9ff', 1.6); back.position.set(0.9, 0.9, -1.6);
    this.lamps = [key, fill, back];
    for (const light of this.lamps) { this.camera.add(light); this.camera.add(light.target); light.target.position.set(0, 0, -1); }
    this.scene.add(this.camera);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.target.set(0, 0.85, 0);
    this.controls.minDistance = 0.04;
    this.controls.maxDistance = 9;
    this.controls.zoomToCursor = true;
    this.controls.addEventListener('change', () => this.invalidate());

    this.body = new THREE.Group();
    this.scene.add(this.body);
    this.floor = turntable(STAGES.graphite);
    this.stage = STAGES.graphite;
    this.scene.add(this.floor);

    this.plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 100);
    this.planes = [this.plane];
    this.parts = meta.parts.map(() => null);
    this.glass = {};
    this.fade = { value: 1 };
    this.raycaster = new THREE.Raycaster();
    this.raycaster.firstHitOnly = false;

    this.quality = true;
    this.dirty = true;
    this.sharpPending = false;
    this.lastChange = 0;
    this.flight = null;
    this.onFrame = [];
    this.style = 'classic';       // 'classic' | 'gravure' | 'holo' | 'xray' | 'lumiere'
    this.projection = null;       // null | 'pyramid' | 'anaglyph'
    this.shared = createShared();
    this.strength = { value: 0.8 };
    this.scan = null;
    this.exposure = 1.22;
    this.setupComposer();
    this.resize();
  }

  setupComposer() {
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: true });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.ao = new GTAOPass(this.scene, this.camera, 4, 4);
    this.ao.blendIntensity = 1.0;
    // Aux ruptures de profondeur l'occlusion peut tomber a zero sur un pixel isole : elle est bornee.
    this.ao.blendMaterial.fragmentShader = this.ao.blendMaterial.fragmentShader
      .replace('texel.rgb, intensity', 'max(texel.rgb, vec3(0.55)), intensity');
    this.ao.updateGtaoMaterial({ radius: 0.022, distanceExponent: 1.4, thickness: 0.02, scale: 1.3, samples: 16 });
    this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 16 });
    this.ao.normalMaterial.clippingPlanes = this.planes;
    this.ao.normalMaterial.side = THREE.DoubleSide;
    // Le socle est exclu de la passe des normales, sinon il y apparait comme une paroi.
    const override = this.ao.renderOverride.bind(this.ao);
    this.ao.renderOverride = (...args) => {
      const hidden = [this.floor, this.caps?.group].filter(o => o?.visible);
      for (const o of hidden) o.visible = false;
      override(...args);
      for (const o of hidden) o.visible = true;
    };
    this.composer.addPass(this.ao);
    this.composer.addPass(new OutputPass());
  }

  // Decale l'image pour laisser libre une part de l'ecran, a droite (x) ou en bas (y).
  shift(x = 0, y = 0) { this.inset = { x, y }; this.offset(); this.invalidate(); }
  // dx, dy : decalage de moins d'un pixel (lissage) ou de mise au point.
  offset(dx = 0, dy = 0) {
    const { x = 0, y = 0 } = this.inset || {}, w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    if (x || y || dx || dy) this.camera.setViewOffset(w, h, x * w / 2 + dx, y * h / 2 + dy, w, h); else this.camera.clearViewOffset();
  }

  invalidate() { this.dirty = true; this.lastChange = performance.now(); }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    // Sur un ecran etroit, le champ s'elargit pour garder le corps entier visible.
    this.camera.fov = w / h < 0.8 ? 40 : 30;
    this.camera.updateProjectionMatrix();
    this.offset();
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.ratio);
    this.composer.setSize(w, h);
    this.glow?.setPixelRatio(this.ratio);
    this.glow?.setSize(w, h);
    this.invalidate();
  }

  // ---- Fond et qualite
  setStage(name) {
    const stage = STAGES[name] || STAGES.graphite;
    this.stage = stage;
    this.lift.value = stage.light || this.style === 'gravure' ? 1 : 0;
    const floor = turntable(stage);
    floor.position.copy(this.floor.position);
    floor.visible = this.floor.visible;
    this.scene.remove(this.floor);
    this.floor.material.map.dispose();
    this.floor.material.dispose();
    this.floor.geometry.dispose();
    this.floor = floor;
    this.scene.add(floor);
    floor.visible = this.style === 'classic' && !this.noFloor;
    this.tintShells?.();
    this.invalidate();
  }

  // 'auto' : nettete maximale, abaissee d'elle-meme si l'appareil peine ; 'haute' ; 'eco'.
  setQuality(mode) {
    const device = window.devicePixelRatio || 1;
    // Sans carte graphique, « automatique » commence d'emblee en econome.
    if (mode === 'auto' && this.software) mode = 'eco';
    this.auto = mode === 'auto';
    this.quality = mode !== 'eco';
    this.ultra = mode === 'ultra' && !this.software;
    tissue.uFine.value = this.ultra ? 1 : 0;
    this.sunlight(this.ultra);
    if (!this.quality) { this.scan = null; this.shared.uReveal.value = 100; }
    this.ratio = mode === 'eco' ? 1 : this.ultra ? Math.min(2.5, Math.max(1.5, device * 1.25)) : Math.min(2, Math.max(device, this.minRatio || 1));
    this.slow = 0;
    this.resize();
  }

  setLight(name) {
    const set = LIGHTS[name] || LIGHTS.studio, [key, fill, back] = this.lamps;
    this.light = set;
    this.ambient ??= this.scene.environmentIntensity;
    this.scene.environmentIntensity = this.ambient * set.ambient;
    [key, fill, back].forEach((lamp, i) => { lamp.intensity = set.power[i]; });
    key.position.set(...set.key); key.target.position.set(0, 0, -1);
    fill.position.set(...set.fill); back.position.set(...set.back);
    this.sunDir = new THREE.Vector3(...set.sun).normalize();
    this.invalidate();
  }
  // Flou des plans eloignes, sur l'image a l'arret seulement (part de la distance de mise au point).
  setLens(name) { this.aperture = { leger: 0.015, fort: 0.04 }[name] || 0; this.invalidate(); }

  // Qualite Ultra : la lampe principale projette des ombres en permanence, pas seulement a l'arret.
  sunlight(on) {
    const [key] = this.lamps;
    if (!on && !key.castShadow) return;
    key.castShadow = on;
    if (on) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      key.shadow.mapSize.set(4096, 4096);
      key.shadow.radius = 3;
      key.shadow.intensity = 0.82;
    }
    this.scene.traverse(o => { if (o.material) for (const m of [o.material].flat()) m.needsUpdate = true; });
  }
  // Les ombres couvrent ce que voit la camera ; la profondeur couvre tout le modele, qui peut projeter la sienne.
  aimSun() {
    const [key] = this.lamps, { camera, controls } = this;
    if (this.sunStale) {
      this.sunStale = false;
      this.sunBall = this.visibleBox().getBoundingSphere(new THREE.Sphere());
      for (const item of this.parts) if (item) { item.mesh.castShadow = !item.ghost && !item.mesh.material.transparent; item.mesh.receiveShadow = true; }
    }
    const ball = this.sunBall;
    if (!ball || !(ball.radius > 0)) return;
    const far = camera.position.distanceTo(controls.target), radius = Math.max(0.02, Math.min(ball.radius, far * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 2.1)), middle = radius < ball.radius ? controls.target : ball.center, depth = ball.radius + middle.distanceTo(ball.center) + 0.05;
    // La lampe est portee par la camera : sa place est donnee dans le repere de la camera.
    camera.updateMatrixWorld();
    const at = camera.worldToLocal(middle.clone());
    key.target.position.copy(at);
    key.position.copy(at).addScaledVector(this.sunDir ||= new THREE.Vector3(...LIGHTS.studio.sun).normalize(), depth);
    const view = key.shadow.camera;
    Object.assign(view, { left: -radius, right: radius, top: radius, bottom: -radius, near: 0.005, far: depth * 2 });
    view.updateProjectionMatrix();
    key.shadow.normalBias = radius / 2048 * 1.8;
    key.shadow.bias = -0.0003;
  }

  // ---- Chargement d'une couche (tampons meshoptimizer). Rend la main regulierement a la page.
  async addLayer(layer, bytes) {
    await ready();
    const generation = this.generation = this.generation || 1;
    let since = performance.now();
    for (let index = 0; index < this.meta.parts.length; index++) {
      const part = this.meta.parts[index];
      if (part.layer !== layer || part.skip) continue;
      // La main est rendue sans redessiner : un rendu par tranche ralentirait les petites machines.
      if (performance.now() - since > 40) {
        await breathe();
        since = performance.now();
        if (generation !== this.generation) return;
      }
      const geometry = decodePart(part.mesh, bytes);
      const mesh = new THREE.Mesh(geometry, this.material(part, principalAxis(geometry.attributes.position.array)));
      mesh.userData.index = index;
      if (part.mesh.thin) mesh.material.userData.uniforms.uThin.value.set(part.mesh.thin, part.cat === 17 ? 1.5 : 0.7);
      mesh.visible = false; // affiche par apply() : rien ne clignote pendant le chargement
      const item = {
        index, mesh, solid: mesh.material, offset: new THREE.Vector3(), goal: new THREE.Vector3(),
        center: geometry.boundingBox.getCenter(new THREE.Vector3()), box: geometry.boundingBox.clone(),
      };
      this.parts[index] = item;
      this.body.add(mesh);
    }
    this.invalidate();
    this.prepareIndex();
  }

  addLevels(layer, bytes) { return addLevels(this, layer, bytes).then(() => this.invalidate()); }

  // Index de selection construit pendant les temps morts, pour que le premier clic soit immediat.
  prepareIndex() {
    if (this.indexing) return;
    this.indexing = true;
    let next = 0;
    const step = deadline => {
      while (next < this.parts.length && deadline.timeRemaining() > 2) {
        const geometry = this.parts[next++]?.mesh.geometry;
        if (geometry && !geometry.boundsTree) geometry.computeBoundsTree();
      }
      if (next < this.parts.length) idle(step);
      else this.indexing = false;
    };
    idle(step);
  }

  material(part, axis) {
    return surfaceMaterial(part, axis, this.planes);
  }

  // Materiau translucide partage par couche.
  glassFor(index) {
    const layer = this.meta.parts[index].layer;
    return this.glass[layer] ||= glassMaterial(layer, { planes: this.planes, fade: this.fade, lift: this.lift, skin: this.meta.sex === 'f' ? 2.2 : 0.55 });
  }

  // Ordre de dessin : pieces pleines, verre, puis la peau du rendu « Lumiere ».
  order(item, index) {
    const skin = this.style === 'lumiere' && this.meta.parts[index].cat === 0 && this.meta.parts[index].layer === 0;
    if (skin) skinVeil(item, this.planes);
    if (item.veil) item.veil.visible = skin;
    item.mesh.renderOrder = skin ? 9 : item.ghost ? 2 : 0;
  }

  // Materiau d'une piece selon le rendu choisi.
  materialFor(index, ghost) {
    const item = this.parts[index];
    if (!NIGHTLY.has(this.style)) return ghost ? this.glassFor(index) : item.solid;
    if (this.style === 'lumiere') {
      item.holo ||= {};
      return item.holo[ghost ? 'aura' : 'lumen'] ||= lumenMaterial(item, this.meta.parts[index].cat, { ghost, shared: this.shared, planes: this.planes, fade: this.fade, crowd: this.crowd ||= { value: 1 } });
    }
    const chosen = item.solid.userData.uniforms.uSelected.value > 0;
    const kind = ghost ? 'glass' : this.style === 'xray' && !chosen ? 'xray' : 'surface';
    item.holo ||= {};
    return item.holo[kind] ||= holoMaterial(item, {
      kind, shared: this.shared, planes: this.planes, strength: this.strength, fade: this.fade,
      weight: kind === 'xray' ? XRAY_WEIGHT[this.meta.parts[index].layer] ?? 2 : 1,
    });
  }

  // Fondu entre deux rendus : la derniere image de l'ancien s'efface par-dessus le nouveau.
  crossfade() {
    if (this.software || calm.matches || !this.lastChange || document.hidden || !this.canvas.clientWidth || this.flat) return;
    const copy = document.createElement('canvas'), { canvas } = this, box = canvas.getBoundingClientRect();
    copy.width = canvas.width; copy.height = canvas.height; copy.className = 'crossfade';
    this.render(false);
    copy.getContext('2d').drawImage(canvas, 0, 0);
    Object.assign(copy.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    canvas.after(copy);
    copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: 'ease-out' }).finished.finally(() => copy.remove());
  }

  // ---- Rendus holographique et rayons X
  setStyle(name) {
    if (!['classic', 'gravure', 'holo', 'xray', 'lumiere'].includes(name) || name === this.style) return;
    if (!this.quiet) this.crossfade();
    this.style = name;
    const night = NIGHTLY.has(name), light = name === 'lumiere';
    if (night && !light && !this.projector) {
      this.projector = createProjector(this.shared);
      this.backdropTexture = holoBackdrop();
      this.scene.add(this.projector);
    }
    this.scene.background = light ? this.lumenTexture ||= lumenBackdrop() : night ? this.backdropTexture : null;
    this.renderer.toneMapping = light ? THREE.ACESFilmicToneMapping : night ? THREE.NoToneMapping : THREE.AgXToneMapping;
    if (this.projector) this.projector.visible = night && !light;
    this.floor.visible = name === 'classic' && !this.noFloor;
    this.lift.value = name === 'gravure' || this.stage.light ? 1 : 0;
    this.parts.forEach((item, i) => { if (item) { item.mesh.material = this.materialFor(i, item.ghost); this.order(item, i); } });
    this.refit();
    if (night) this.materialize();
    else this.shared.uReveal.value = 100;
    this.invalidate();
  }

  // Le projecteur et la finesse des lignes suivent la taille de ce qui est affiche.
  refit() {
    const box = this.visibleBox();
    if (box.isEmpty()) return;
    this.extent = { min: box.min.y, max: box.max.y };
    const height = Math.max(0.02, box.max.y - box.min.y);
    this.shared.uFreq.value = 1500 / height;
    this.shared.uBand.value = 1500 / height;
    // Plus il y a de pieces superposees, plus chaque contour additif doit etre discret.
    const count = this.parts.filter(p => p && p.mesh.visible).length;
    this.strength.value = Math.max(0.16, Math.min(0.9, 9 / Math.sqrt(count + 1) * 0.55));
    // Verre superpose : l'eclat de chaque piece baisse avec leur nombre.
    if (this.crowd) this.crowd.value = Math.max(0.35, Math.min(1, 5 / Math.sqrt(count + 1)));
    this.projector?.fit(box);
  }

  // Le modele apparait de bas en haut, derriere une ligne de lumiere.
  materialize() {
    // Sans animation (qualite economique, mouvement reduit), rien ne ferait monter la ligne : tout est montre d'emblee.
    if (!this.animated || !this.extent) { this.shared.uReveal.value = 100; return; }
    this.scan = { start: performance.now(), length: 1500 };
    this.shared.uReveal.value = this.extent.min;
    this.invalidate();
  }

  get animated() { return NIGHTLY.has(this.style) && this.quality && !calm.matches; }

  animate(now) {
    const { uTime, uSweep, uReveal } = this.shared;
    uTime.value = now / 1000;
    if (this.extent) {
      const { min, max } = this.extent, height = max - min;
      uSweep.value = min - height * 0.3 + (now / 5200 % 1) * height * 1.6;
      if (this.scan) {
        const t = Math.min(1, (now - this.scan.start) / this.scan.length);
        uReveal.value = min + (height * 1.05) * t * t * (3 - 2 * t);
        if (t >= 1) { this.scan = null; uReveal.value = 100; }
      }
    }
    this.invalidate();
  }

  // ---- Projection en relief
  setProjection(name) {
    this.flat?.dispose();
    this.flat = null;
    this.projection = name || null;
    const make = { pyramid: createPyramid, anaglyph: createAnaglyph }[name];
    if (make) this.flat = make(this.renderer, this.scene, this.camera, this.controls.target);
    this.invalidate();
  }

  // "Studio photo" : l'image s'affine a l'arret. Seulement en rendu classique, en qualite non economique.
  setStill(on) { this.photo = on; this.invalidate(); }
  get refining() { return this.photo && this.quality && !(this.auto && this.weak) && this.style === 'classic' && !this.flat; }

  backdrop() { return this.style === 'gravure' ? STAGES.ivoire : this.style === 'classic' ? this.stage : NIGHT; }

  holoRender(sharp) {
    if (!this.bloom) {
      const size = new THREE.Vector2();
      this.renderer.getSize(size);
      this.glow = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: true }));
      this.glow.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(size, 0.42, 0.45, 0.42);
      this.glow.addPass(this.bloom);
      this.glow.addPass(new OutputPass());
      this.glow.setPixelRatio(this.ratio);
      this.glow.setSize(size.x, size.y);
    }
    const light = this.style === 'lumiere';
    Object.assign(this.bloom, light ? { strength: 0.62, radius: 0.72, threshold: 0.3 } : { strength: 0.42, radius: 0.45, threshold: 0.42 });
    // Le halo coute cher : il est coupe en qualite economique.
    if (this.quality) this.glow.render();
    else this.renderer.render(this.scene, this.camera);
  }

  // states : par piece, { shown, ghost, selected }.
  apply(states) {
    let ghosts = false, chosen = false;
    const lively = this.lively;
    this.parts.forEach((item, i) => {
      if (!item) return;
      const s = states(i), was = item.mesh.visible && !item.ghost ? 1 : 0;
      item.mesh.visible = s.shown;
      item.ghost = s.ghost;
      item.solid.userData.uniforms.uSelected.value = s.selected ? 1 : 0;
      item.mesh.material = this.materialFor(i, s.ghost);
      this.order(item, i);
      if (lively && was !== (s.shown && !s.ghost ? 1 : 0) && !(s.shown && s.ghost)) this.dissolve(item, !s.shown);
      ghosts ||= s.shown && s.ghost;
      chosen ||= s.shown && s.selected;
    });
    // Autour d'une structure mise en evidence, le verre s'efface davantage.
    this.fade.value = chosen ? 0.5 : 1;
    this.hasGhosts = ghosts;
    this.sunStale = true;
    if (this.style !== 'classic') this.refit();
    this.invalidate();
  }

  // Une couche qu'on retire ou qu'on remet se dissout, au lieu de disparaitre d'un coup. L'etat, lui, change aussitot :
  // la piece qui s'en va n'est plus qu'une image, ni cliquable ni comptee. Cote a cote, deux etats alternent a chaque image : pas de fondu.
  get lively() {
    return !this.loading && !calm.matches && !document.hidden && !NIGHTLY.has(this.style) && !this.flat && !this.twin
      && (this.dissolves ?? (this.quality && !this.software));
  }
  dissolve(item, leaving) {
    const uniform = item.solid.userData.uniforms.uGone;
    if (!uniform) return;
    const now = performance.now(), from = item.gone ? uniform.value : leaving ? 0 : 1;
    if (leaving && !item.leaver) {
      item.leaver = new THREE.Mesh(item.mesh.geometry, item.solid);
      item.leaver.position.copy(item.mesh.position);
      item.leaver.quaternion.copy(item.mesh.quaternion);
      this.scene.add(item.leaver);
    } else if (!leaving && item.leaver) { item.leaver.removeFromParent(); item.leaver = null; }
    uniform.value = from;
    item.gone = { from, to: leaving ? 1 : 0, start: now };
    (this.going ||= new Set()).add(item);
  }
  stepDissolve(now) {
    if (!this.going?.size) return;
    for (const item of this.going) {
      const { from, to, start } = item.gone, t = Math.max(0, Math.min(1, (now - start) / 420)), uniform = item.solid.userData.uniforms.uGone;
      uniform.value = from + (to - from) * t * t * (3 - 2 * t);
      if (t < 1) continue;
      uniform.value = 0;
      item.gone = undefined;
      item.leaver?.removeFromParent();
      item.leaver = null;
      this.going.delete(item);
    }
    this.invalidate();
  }

  setHover(index) {
    if (this.hovered === index) return;
    for (const [i, value] of [[this.hovered, 0], [index, 1]]) {
      if (i != null && this.parts[i]) this.parts[i].solid.userData.uniforms.uHover.value = value;
    }
    this.hovered = index;
    this.invalidate();
  }

  visibleBox(filter) {
    const box = new THREE.Box3(), one = new THREE.Box3();
    this.parts.forEach((item, i) => {
      if (!item || !item.mesh.visible || (filter && !filter(i))) return;
      box.union(one.copy(item.box).translate(item.goal));
    });
    return box;
  }

  // Distance a laquelle une taille donnee tient dans l'image, vue depuis une direction.
  reach(size, dir, least = this.minFrame || 0.12) {
    const half = THREE.MathUtils.degToRad(this.camera.fov / 2), across = Math.abs(dir.x) > 0.7 ? size.z : size.x, { x = 0, y = 0 } = this.inset || {};
    return Math.max(least, Math.max(size.y / 2 / (Math.tan(half) * (1 - y)), across / 2 / (Math.tan(half) * this.camera.aspect * (1 - Math.abs(x)))) * (this.margin || 1.22) + Math.max(size.x, size.z) / 2);
  }

  // Vol de camera vers une boite, en conservant ou imposant une direction.
  flyTo(box, direction, instant, length = 650) {
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const dir = direction ? direction.clone().normalize()
      : this.camera.position.clone().sub(this.controls.target).normalize();
    const distance = this.reach(size, dir);
    const goal = center.clone().addScaledVector(dir, distance);
    if (instant) { this.camera.position.copy(goal); this.controls.target.copy(center); this.invalidate(); return; }
    this.flight = {
      start: null, length,
      from: this.camera.position.clone().sub(this.controls.target), to: goal.clone().sub(center),
      fromTarget: this.controls.target.clone(), toTarget: center,
    };
    this.invalidate();
  }

  // Rejoint une position de camera donnee (position et point vise), d'un coup si length vaut 0.
  flyToPose(position, target, length = 650) {
    const goal = new THREE.Vector3(...position), center = new THREE.Vector3(...target);
    if (!length || calm.matches) {
      this.flight = null;
      this.camera.position.copy(goal);
      this.controls.target.copy(center);
    } else {
      this.flight = {
        start: null, length,
        from: this.camera.position.clone().sub(this.controls.target), to: goal.sub(center),
        fromTarget: this.controls.target.clone(), toTarget: center,
      };
    }
    this.invalidate();
  }

  stepFlight(now) {
    const f = this.flight;
    f.start ??= now; // le temps ne court qu'a partir de la premiere image : preparer une scene peut la retarder
    const t = Math.min(1, (now - f.start) / f.length), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const a = new THREE.Spherical().setFromVector3(f.from), b = new THREE.Spherical().setFromVector3(f.to);
    let turn = b.theta - a.theta;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const s = new THREE.Spherical(THREE.MathUtils.lerp(a.radius, b.radius, e),
      THREE.MathUtils.lerp(a.phi, b.phi, e), a.theta + turn * e);
    this.controls.target.lerpVectors(f.fromTarget, f.toTarget, e);
    this.camera.position.setFromSpherical(s).add(this.controls.target);
    if (t >= 1) this.flight = null;
    this.invalidate();
  }

  // Coupe : axis 0 aucune, 1 axiale, 2 coronale, 3 sagittale.
  setClip(axis, position, flip, tilt) {
    this.cutting = !!axis;
    if (!axis) { this.plane.set(new THREE.Vector3(0, -1, 0), 100); this.invalidate(); return; }
    const box = this.visibleBox();
    if (box.isEmpty()) return;
    const normal = [null, new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)][axis].clone();
    const pivot = axis === 1 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    normal.applyAxisAngle(pivot, (tilt - 0.5) * Math.PI);
    const key = ['y', 'z', 'x'][axis - 1];
    const point = box.getCenter(new THREE.Vector3());
    point[key] = THREE.MathUtils.lerp(box.min[key], box.max[key], position);
    if (flip) normal.negate();
    this.plane.setFromNormalAndCoplanarPoint(normal, point);
    this.invalidate();
  }

  // Piece et point sous le curseur : ignore le translucide et la partie coupee.
  pick(x, y) {
    const rect = this.canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2((x - rect.left) / rect.width * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(pointer, this.camera);
    return this.firstHit();
  }

  // Une piece est "apparente" si, de face, de dos ou de profil, un rayon l'atteint en premier.
  exposed(index, samples = 14) {
    const item = this.parts[index];
    if (!item || !item.mesh.visible || item.ghost) return false;
    const position = item.mesh.geometry.attributes.position, point = new THREE.Vector3();
    const step = Math.max(1, Math.floor(position.count / samples));
    for (const axis of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]]) {
      const from = new THREE.Vector3(...axis);
      let seen = 0;
      for (let v = 0; v < position.count; v += step) {
        point.fromBufferAttribute(position, v).add(item.offset);
        this.raycaster.ray.origin.copy(point).addScaledVector(from, 3);
        this.raycaster.ray.direction.copy(from).negate();
        if (this.firstHit()?.index === index && ++seen >= 2) return true;
      }
    }
    return false;
  }

  firstHit() {
    let best = null;
    const sphere = new THREE.Sphere(), hits = [];
    for (const item of this.parts) {
      if (!item || !item.mesh.visible || item.ghost) continue;
      sphere.copy(item.mesh.geometry.boundingSphere);
      sphere.center.add(item.mesh.position);
      if (!this.raycaster.ray.intersectsSphere(sphere)) continue;
      const geometry = item.mesh.geometry;
      if (!geometry.boundsTree) geometry.computeBoundsTree();
      hits.length = 0;
      item.mesh.raycast(this.raycaster, hits);
      for (const hit of hits) {
        if (this.plane.distanceToPoint(hit.point) < 0) continue;
        if (!best || hit.distance < best.distance) best = { distance: hit.distance, index: item.index, point: hit.point.clone() };
      }
    }
    return best;
  }

  project(point) {
    const v = point.clone().project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return { x: (v.x + 1) / 2 * rect.width, y: (1 - v.y) / 2 * rect.height, front: v.z < 1 };
  }

  render(sharp) {
    // Une image definitive (arret, capture, planche, video) ne montre jamais une piece a moitie dissoute.
    if (sharp) this.stepDissolve(Infinity);
    if (this.cutting || this.caps?.group.visible) (this.caps ||= new Caps(this)).update();
    // Vue en mouvement : maillages alleges, a un ecart invisible. L'image a l'arret et les captures gardent tout.
    if (sharp || this.plain) return this.draw(sharp);
    const restore = thin(this, this.lensing || this.renderer.domElement.height, this.quality ? 0.5 : 1);
    try { this.draw(sharp); } finally { restore(); }
  }

  draw(sharp) {
    if (this.flat) return this.flat.render(this.projection === 'pyramid' ? [this.floor, this.projector].filter(o => o?.visible) : []);
    tissue.uInk.value = this.style === 'gravure' ? 1 : 0;
    wave.uPixel.value = 2 / (this.camera.projectionMatrix.elements[5] * (this.canvas.clientHeight || 800));
    // Zone de la lentille (sa taille en pixels) : un dessin direct, sans passe d'ecran entier.
    if (this.lensing) {
      tissue.uInkScale.value = Math.max(1, this.ratio * 0.9);
      this.renderer.render(this.scene, this.camera);
      if (this.style === 'gravure') (this.lensTracer ||= new Tracer(this)).draw(this.lensing, this.lensing, tissue.uInkScale.value);
      return;
    }
    if (NIGHTLY.has(this.style)) return this.holoRender(sharp);
    if (this.style === 'gravure') return this.engrave(sharp);
    if (this.ultra) this.aimSun();
    if (sharp && this.refining) {
      // Demande d'image finie (capture, impression) : toutes les passes d'un coup.
      this.still ||= new Still(this);
      this.still.reset();
      while (this.still.step());
      return this.still.present();
    }
    // L'occlusion ambiante ne s'applique qu'aux vues sans transparence.
    if ((sharp || this.ultra) && this.quality && !this.hasGhosts) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  // Traits dans la matiere, puis contours. En qualite econome, les contours attendent l'arret de la vue.
  engrave(sharp) {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    tissue.uInkScale.value = Math.max(1, (this.inkScale || this.ratio) * 0.9);
    this.renderer.render(this.scene, this.camera);
    if (sharp || this.quality) (this.tracer ||= new Tracer(this)).draw(size.x, size.y, tissue.uInkScale.value);
  }

  // Ce qui se voit, mesure sur une petite image (voir Tracer.census). points : ajoute la position dans l'espace.
  census(width = 420, points = true) {
    const { camera } = this, height = Math.max(2, Math.round(width / camera.aspect));
    const found = (this.tracer ||= new Tracer(this)).census(width, height);
    if (points) {
      camera.updateMatrixWorld();
      for (const f of found) {
        const ray = new THREE.Vector3(f.x * 2 - 1, 1 - f.y * 2, 0.5).applyMatrix4(camera.projectionMatrixInverse);
        f.point = ray.multiplyScalar(-f.far / ray.z).applyMatrix4(camera.matrixWorld);
      }
    }
    return found;
  }

  // Image d'une part de l'ecran, a la definition voulue. box : { x, y, width, height } en pixels de la page, relatif au canevas ;
  // elle est placee au milieu du cadre `inner` de l'image produite. Le reste de la scene deborde autour.
  shoot(width, height, box, inner, style) {
    const { renderer, camera, canvas } = this, w = canvas.clientWidth, h = canvas.clientHeight, before = this.style, { x = 0, y = 0 } = this.inset || {};
    // Ce que le modele occupe, projete a plat, meme hors de l'ecran : le cadre s'y resserre, et ne montre pas de vide s'il peut l'eviter.
    const all = this.visibleBox(), whole = { x: 0, y: 0, width: w, height: h };
    if (!all.isEmpty()) {
      const xs = [], ys = [], corner = new THREE.Vector3();
      for (let i = 0; i < 8; i++) {
        const p = this.project(corner.set(i & 1 ? all.max.x : all.min.x, i & 2 ? all.max.y : all.min.y, i & 4 ? all.max.z : all.min.z));
        if (p.front) { xs.push(p.x); ys.push(p.y); }
      }
      if (xs.length === 8) Object.assign(whole, { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) });
    }
    const x1 = Math.max(box.x, whole.x), x2 = Math.min(box.x + box.width, whole.x + whole.width), y1 = Math.max(box.y, whole.y), y2 = Math.min(box.y + box.height, whole.y + whole.height);
    if (x2 - x1 > 20 && y2 - y1 > 20) box = { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
    const k = Math.min(inner.width / box.width, inner.height / box.height);
    const middle = (start, length, first, size, room) => {
      const span = room / k;
      return size <= span ? first + size / 2 : Math.max(first + span / 2, Math.min(first + size - span / 2, start + length / 2));
    };
    const left = middle(box.x, box.width, whole.x, whole.width, inner.width) * k - (inner.x + inner.width / 2), top = middle(box.y, box.height, whole.y, whole.height, inner.height) * k - (inner.y + inner.height / 2);
    const kept = this.quality;
    // Pendant la prise de vue, le cadrage de l'image remplace celui de l'ecran, tremblement du lissage compris.
    this.offset = (dx = 0, dy = 0) => camera.setViewOffset(w * k, h * k, left + x * w * k / 2 + dx, top + y * h * k / 2 + dy, width, height);
    this.framing = () => h * k;
    this.quiet = true;
    this.quality = true;
    if (style && style !== before) this.setStyle(style);
    this.quiet = false;
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    this.composer.setPixelRatio(1);
    this.composer.setSize(width, height);
    this.inkScale = height / 1000;
    this.offset();
    const floor = this.floor.visible;
    this.floor.visible = false;
    this.render(true);
    const picture = document.createElement('canvas');
    picture.width = width; picture.height = height;
    picture.getContext('2d').drawImage(canvas, 0, 0);
    const seen = (this.tracer ||= new Tracer(this)).census(Math.round(width / 4), Math.round(height / 4));
    this.floor.visible = floor;
    delete this.offset;
    this.framing = null;
    this.inkScale = 0;
    this.quality = kept;
    this.quiet = true;
    if (style && style !== before) this.setStyle(before);
    this.quiet = false;
    this.resize();
    this.render(false);
    return { picture, seen };
  }

  // Deux images consecutives espacees de plus de 45 ms, de facon repetee : l'appareil peine.
  watch(now) {
    const gap = now - (this.previous || 0);
    this.previous = now;
    if (!this.auto || this.ratio <= 1 || gap > 250 || this.loading) return;
    this.slow = gap > 45 ? this.slow + 1 : Math.max(0, this.slow - 1);
    if (this.slow > 24) {
      this.slow = 0;
      this.ratio = Math.max(1, this.ratio - 0.5);
      this.resize();
    }
  }

  // Tout ce qui bouge d'une image a l'autre, a l'ecran comme dans un casque.
  tick(now) {
    let moving = false;
    for (const item of this.parts) {
      if (!item || item.offset.distanceToSquared(item.goal) < 1e-8) continue;
      item.offset.lerp(item.goal, 0.16);
      if (item.offset.distanceToSquared(item.goal) < 1e-8) item.offset.copy(item.goal);
      item.mesh.position.copy(item.offset);
      moving = true;
    }
    if (moving) this.invalidate();
    this.stepDissolve(now);
    for (const hook of this.onFrame) hook(now);
    // Animations holographiques a 30 images par seconde au plus, pour menager la batterie.
    if (this.animated && now - (this.animatedAt || 0) > 32) { this.animatedAt = now; this.animate(now); }
  }

  start() {
    const loop = now => {
      requestAnimationFrame(loop);
      if (this.renderer.xr.isPresenting) return; // en realite virtuelle, le casque donne la cadence
      if (this.flight) this.stepFlight(now);
      // Toujours avant controls.update() : la visee doit etre recalculee dans la meme image, sinon la vue tremble.
      else this.cruise?.(now);
      this.controls.update();
      this.tick(now);
      if (this.dirty) {
        this.dirty = false;
        this.still?.reset();
        this.watch(now);
        this.loupe?.();
        if (this.twin) this.twin(); else this.render(false);
        this.sharpPending = !this.twin && !this.flat && (this.quality && this.style === 'classic' || !this.quality && this.style === 'gravure');
      } else if (this.sharpPending && this.refining && now - this.lastChange > 200) {
        this.still ||= new Still(this);
        const more = this.still.step();
        this.still.present();
        // Un appareil trop lent s'en tient a quelques passes : la page doit rester vive.
        if (this.still.count > 3) this.lag = Math.max(this.lag * 0.8, now - this.stillAt);
        else this.lag = 0;
        this.stillAt = now;
        this.sharpPending = more && !(this.still.count >= 12 && this.lag > 160);
        // En qualite automatique, un appareil sans vraie carte graphique y renonce : la page passe avant l'image.
        if (this.auto && this.still.count === 6 && this.lag > 90) { this.weak = true; this.sharpPending = true; }
      } else if (this.sharpPending && now - this.lastChange > 260) {
        // Image au repos : occlusion ambiante pour detacher les reliefs.
        this.sharpPending = false;
        this.render(true);
      }
    };
    requestAnimationFrame(loop);
  }
}
