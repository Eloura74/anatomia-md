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
import { MeshoptDecoder } from 'meshoptimizer/decoder';

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

// Cede la main au navigateur pour que l'interface reste reactive pendant un long travail.
const breathe = () => new Promise(done => setTimeout(done, 0));
const idle = window.requestIdleCallback || (hook => setTimeout(() => hook({ timeRemaining: () => 8 }), 30));

// Categories dans l'ordre de l'enum anatomia::Category. Couleurs illustratives.
const LOOKS = [
  { color: '#c99a83', rough: 0.62 },              // peau
  { color: '#8e2f27', rough: 0.50, fiber: 1 },    // muscle
  { color: '#d9ccae', rough: 0.58, grain: 1.4 },  // os
  { color: '#a9bfc2', rough: 0.34 },              // cartilage
  { color: '#d8d0bd', rough: 0.40, fiber: 0.55 }, // ligament, tendon
  { color: '#b4251f', rough: 0.36 },              // artere
  { color: '#3553a0', rough: 0.40 },              // veine
  { color: '#d9b545', rough: 0.46 },              // nerf
  { color: '#c3948c', rough: 0.52, grain: 1.2 },  // encephale
  { color: '#922f2c', rough: 0.40, fiber: 0.6 },  // coeur
  { color: '#6e2a20', rough: 0.40 },              // foie
  { color: '#c57f7d', rough: 0.55, grain: 2.0 },  // poumon
  { color: '#81382c', rough: 0.42 },              // rein
  { color: '#5f2338', rough: 0.40 },              // rate
  { color: '#bb7c66', rough: 0.44 },              // digestif et autres organes
  { color: '#8c7468', rough: 0.50 },              // non classe
];

const SURFACE_PARS = /* glsl */`
uniform vec3 uAxis;
uniform float uFiber;
uniform float uGrain;
uniform float uSelected;
uniform float uHover;
uniform vec3 uCapColor;
varying vec3 vObject;
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;

// Teinte variee, stries le long du plus grand axe (illustratif, pas histologique).
const SURFACE_COLOR = /* glsl */`
#include <color_fragment>
{
  float mottle = noise3(vObject * 95.0) * 0.65 + noise3(vObject * 330.0) * 0.35;
  diffuseColor.rgb *= 1.0 + (mottle - 0.5) * 0.22 * (1.0 + uGrain * 0.35);
  if (uFiber > 0.0) {
    float along = dot(vObject, uAxis);
    vec3 across = vObject - along * uAxis;
    float streak = noise3(across * 720.0 + uAxis * along * 34.0);
    float fine = noise3(across * 1600.0 + uAxis * along * 70.0);
    float s = (streak - 0.5) * 0.55 + (fine - 0.5) * 0.25;
    diffuseColor.rgb *= 1.0 + s * uFiber;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.45, 0.38), smoothstep(0.22, 0.42, s) * 0.35 * uFiber);
  }
}
`;

const SURFACE_LIGHT = /* glsl */`
#include <emissivemap_fragment>
{
  float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
  float rim = pow(max(0.0, 1.0 - facing), 3.0);
  totalEmissiveRadiance += diffuseColor.rgb * rim * 0.28;
  totalEmissiveRadiance += vec3(0.02, 0.50, 0.43) * uSelected * (0.16 + rim * 1.5);
  totalEmissiveRadiance += vec3(0.35, 0.55, 0.60) * uHover * (0.07 + rim * 0.45);
}
`;

// Faces arriere visibles pendant une coupe : teinte unie pour figurer la section.
const SURFACE_END = /* glsl */`
if (!gl_FrontFacing) gl_FragColor = linearToOutputTexel(vec4(uCapColor, 1.0));
#include <dithering_fragment>
`;

// Fonds de la vue 3D. light : les contours translucides sont assombris pour rester lisibles.
export const STAGES = {
  graphite: { label: 'Graphite', stops: ['#263341', '#121a24', '#070a0f'], light: false, floor: '150,185,210', shadow: 0.62, credit: 'rgba(220,232,242,0.72)' },
  nuit: { label: 'Nuit bleue', stops: ['#1c3a5e', '#0d1d38', '#040914'], light: false, floor: '130,180,240', shadow: 0.55, credit: 'rgba(214,230,250,0.75)' },
  noir: { label: 'Noir (projection)', stops: ['#000000', '#000000', '#000000'], light: false, floor: '120,140,160', shadow: 0, credit: 'rgba(210,220,230,0.7)' },
  ivoire: { label: 'Planche ivoire', stops: ['#fbf6ea', '#f0e8d6', '#ddd2bb'], light: true, floor: '110,90,60', shadow: 0.22, credit: 'rgba(60,48,30,0.72)' },
  blanc: { label: 'Blanc (impression)', stops: ['#ffffff', '#ffffff', '#ffffff'], light: true, floor: '90,110,130', shadow: 0.16, credit: 'rgba(40,52,66,0.72)' },
};

export { SURFACE_PARS };
export class Viewer {
  constructor(canvas, meta) {
    this.canvas = canvas;
    this.meta = meta;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    this.renderer.localClippingEnabled = true;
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
    for (const light of [key, fill, back]) { this.camera.add(light); this.camera.add(light.target); light.target.position.set(0, 0, -1); }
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
    this.setupComposer();
    this.resize();
  }

  setupComposer() {
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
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
      const floor = this.floor.visible;
      this.floor.visible = false;
      override(...args);
      this.floor.visible = floor;
    };
    this.composer.addPass(this.ao);
    this.composer.addPass(new OutputPass());
  }

  invalidate() { this.dirty = true; this.lastChange = performance.now(); }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    // Sur un ecran etroit, le champ s'elargit pour garder le corps entier visible.
    this.camera.fov = w / h < 0.8 ? 40 : 30;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.ratio);
    this.composer.setSize(w, h);
    this.invalidate();
  }

  // ---- Fond et qualite
  setStage(name) {
    const stage = STAGES[name] || STAGES.graphite;
    this.stage = stage;
    this.lift.value = stage.light ? 1 : 0;
    const floor = turntable(stage);
    floor.position.copy(this.floor.position);
    floor.visible = this.floor.visible;
    this.scene.remove(this.floor);
    this.floor.material.map.dispose();
    this.floor.material.dispose();
    this.floor.geometry.dispose();
    this.floor = floor;
    this.scene.add(floor);
    this.tintShells?.();
    this.invalidate();
  }

  // 'auto' : nettete maximale, abaissee d'elle-meme si l'appareil peine ; 'haute' ; 'eco'.
  setQuality(mode) {
    const device = window.devicePixelRatio || 1;
    this.auto = mode === 'auto';
    this.quality = mode !== 'eco';
    this.ratio = mode === 'eco' ? 1 : Math.min(2, Math.max(device, this.minRatio || 1));
    this.slow = 0;
    this.resize();
  }

  // ---- Chargement d'une couche (tampons meshoptimizer). Rend la main regulierement a la page.
  async addLayer(layer, bytes) {
    await MeshoptDecoder.ready;
    const generation = this.generation = this.generation || 1;
    let since = performance.now();
    for (let index = 0; index < this.meta.parts.length; index++) {
      const part = this.meta.parts[index];
      if (part.layer !== layer) continue;
      // La main est rendue sans redessiner : un rendu par tranche ralentirait les petites machines.
      if (performance.now() - since > 40) {
        await breathe();
        since = performance.now();
        if (generation !== this.generation) return;
      }
      const m = part.mesh;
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
      const mesh = new THREE.Mesh(geometry, this.material(part, principalAxis(positions)));
      mesh.userData.index = index;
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
    const look = LOOKS[part.cat] || LOOKS[15];
    const material = new THREE.MeshStandardMaterial({
      color: look.color, roughness: look.rough, metalness: 0, side: THREE.DoubleSide, dithering: true,
      clippingPlanes: this.planes,
    });
    return this.decorate(material, look, axis);
  }

  // Ajoute teinte variee, stries, liseres, surbrillance et teinte de coupe a un materiau standard.
  decorate(material, look, axis, extra) {
    const uniforms = {
      uAxis: { value: axis }, uFiber: { value: look.fiber || 0 }, uGrain: { value: look.grain || 0 },
      uSelected: { value: 0 }, uHover: { value: 0 },
      uCapColor: { value: new THREE.Color(material.color).multiplyScalar(0.55) },
    };
    material.userData.uniforms = uniforms;
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vObject;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObject = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + SURFACE_PARS)
        .replace('#include <color_fragment>', SURFACE_COLOR)
        .replace('#include <emissivemap_fragment>', SURFACE_LIGHT)
        .replace('#include <dithering_fragment>', SURFACE_END);
      extra?.(shader);
    };
    material.customProgramCacheKey = () => extra ? 'anatomia-organe' : 'anatomia-surface';
    return material;
  }

  // Materiau translucide partage par couche : contours denses, centre clair (aspect radiographique).
  glassFor(index) {
    const layer = this.meta.parts[index].layer;
    if (!this.glass[layer]) {
      const tints = ['#d9b7a4', '#c4766c', '#cfd9e6', '#d9605a', '#6d8fe0', '#e0c566', '#c99b93', '#b9a69c'];
      this.glass[layer] = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.FrontSide, clipping: true, clippingPlanes: this.planes,
        uniforms: { uColor: { value: new THREE.Color(tints[layer]) }, uStrength: { value: layer === 1 || layer === 0 ? 0.55 : 0.85 }, uFade: this.fade, uLift: this.lift },
        vertexShader: /* glsl */`
          #include <clipping_planes_pars_vertex>
          varying vec3 vNormalView; varying vec3 vView;
          void main() {
            #include <begin_vertex>
            #include <project_vertex>
            #include <clipping_planes_vertex>
            vNormalView = normalize(normalMatrix * normal); vView = -mvPosition.xyz;
          }`,
        fragmentShader: /* glsl */`
          #include <clipping_planes_pars_fragment>
          uniform vec3 uColor; uniform float uStrength; uniform float uFade; uniform float uLift; varying vec3 vNormalView; varying vec3 vView;
          void main() {
            #include <clipping_planes_fragment>
            float f = 1.0 - abs(dot(normalize(vNormalView), normalize(vView)));
            gl_FragColor = vec4(uColor * (1.0 - 0.62 * uLift), (0.012 + 0.30 * f * f * f) * uStrength * uFade * (1.0 + 0.9 * uLift));
            #include <colorspace_fragment>
          }`,
      });
    }
    return this.glass[layer];
  }

  // states : par piece, { shown, ghost, selected }.
  apply(states) {
    let ghosts = false, chosen = false;
    this.parts.forEach((item, i) => {
      if (!item) return;
      const s = states(i);
      item.mesh.visible = s.shown;
      item.ghost = s.ghost;
      item.mesh.material = s.ghost ? this.glassFor(i) : item.solid;
      item.mesh.renderOrder = s.ghost ? 2 : 0;
      item.solid.userData.uniforms.uSelected.value = s.selected ? 1 : 0;
      ghosts ||= s.shown && s.ghost;
      chosen ||= s.shown && s.selected;
    });
    // Autour d'une structure mise en evidence, le verre s'efface davantage.
    this.fade.value = chosen ? 0.5 : 1;
    this.hasGhosts = ghosts;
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

  // Vol de camera vers une boite, en conservant ou imposant une direction.
  flyTo(box, direction, instant) {
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const dir = direction ? direction.clone().normalize()
      : this.camera.position.clone().sub(this.controls.target).normalize();
    const half = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const across = Math.abs(dir.x) > 0.7 ? size.z : size.x;
    const distance = Math.max(this.minFrame || 0.12, Math.max(size.y / 2 / Math.tan(half), across / 2 / (Math.tan(half) * this.camera.aspect))
      * (this.margin || 1.22) + Math.max(size.x, size.z) / 2);
    const goal = center.clone().addScaledVector(dir, distance);
    if (instant) { this.camera.position.copy(goal); this.controls.target.copy(center); this.invalidate(); return; }
    this.flight = {
      start: performance.now(), length: 650,
      from: this.camera.position.clone().sub(this.controls.target), to: goal.clone().sub(center),
      fromTarget: this.controls.target.clone(), toTarget: center,
    };
    this.invalidate();
  }

  stepFlight(now) {
    const f = this.flight;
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
    if (sharp && this.quality && !this.hasGhosts) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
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

  start() {
    const loop = now => {
      requestAnimationFrame(loop);
      if (this.flight) this.stepFlight(now);
      this.controls.update();
      let moving = false;
      for (const item of this.parts) {
        if (!item || item.offset.distanceToSquared(item.goal) < 1e-8) continue;
        item.offset.lerp(item.goal, 0.16);
        if (item.offset.distanceToSquared(item.goal) < 1e-8) item.offset.copy(item.goal);
        item.mesh.position.copy(item.offset);
        moving = true;
      }
      if (moving) this.invalidate();
      for (const hook of this.onFrame) hook(now);
      if (this.dirty) {
        this.dirty = false;
        this.watch(now);
        this.render(false);
        this.sharpPending = this.quality;
      } else if (this.sharpPending && now - this.lastChange > 260) {
        // Image au repos : occlusion ambiante pour detacher les reliefs.
        this.sharpPending = false;
        this.render(true);
      }
    };
    requestAnimationFrame(loop);
  }
}

// Plus grand axe d'un nuage de points (iteration de puissance sur la covariance).
function principalAxis(p) {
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

// Socle : ombre douce et graduations.
function turntable(stage) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const g = canvas.getContext('2d');
  const shadow = g.createRadialGradient(512, 512, 10, 512, 512, 500);
  shadow.addColorStop(0, `rgba(0,0,0,${stage.shadow})`);
  shadow.addColorStop(0.45, `rgba(0,0,0,${stage.shadow * 0.4})`);
  shadow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = shadow;
  g.fillRect(0, 0, 1024, 1024);
  g.strokeStyle = `rgba(${stage.floor},0.22)`;
  for (const [radius, width] of [[330, 2], [430, 1]]) {
    g.lineWidth = width;
    g.beginPath(); g.arc(512, 512, radius, 0, Math.PI * 2); g.stroke();
  }
  for (let i = 0; i < 72; i++) {
    const a = i / 72 * Math.PI * 2, r = i % 6 ? 420 : 405;
    g.beginPath(); g.moveTo(512 + Math.cos(a) * r, 512 + Math.sin(a) * r);
    g.lineTo(512 + Math.cos(a) * 430, 512 + Math.sin(a) * 430); g.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }));
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}
