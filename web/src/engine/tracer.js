// Passe auxiliaire : pour chaque pixel, quelle piece, a quelle profondeur, tournee comment.
// Elle sert aux contours du rendu « Gravure » et a placer les noms sur ce qui se voit vraiment.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const SCREEN = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// Un demi-flottant ne compte juste que jusqu'a 2048 : au-dela, le numero de piece passe en negatif. 0 = vide.
export const encode = id => (id <= 2048 ? id : 2048 - id);
export const decode = value => { const id = Math.round(value); return id < 0 ? 2048 - id : id; };

export class Tracer {
  constructor(viewer) {
    this.viewer = viewer;
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.material = Object.assign(new THREE.ShaderMaterial({
      side: THREE.DoubleSide, clipping: true, clippingPlanes: viewer.planes, uniforms: { uId: { value: 0 } },
      vertexShader: /* glsl */`
        #include <clipping_planes_pars_vertex>
        #include <skinning_pars_vertex>
        varying vec3 vNormalView; varying float vFar;
        void main() {
          vec3 objectNormal = normal;
          #include <skinbase_vertex>
          #include <skinnormal_vertex>
          #include <begin_vertex>
          #include <skinning_vertex>
          #include <project_vertex>
          #include <clipping_planes_vertex>
          vNormalView = normalMatrix * objectNormal; vFar = -mvPosition.z;
        }`,
      fragmentShader: /* glsl */`
        #include <clipping_planes_pars_fragment>
        uniform float uId; varying vec3 vNormalView; varying float vFar;
        void main() {
          #include <clipping_planes_fragment>
          vec3 n = gl_FrontFacing ? normalize(vNormalView) : vec3(0.0, 0.0, 1.0);
          gl_FragColor = vec4(n.xy, uId, vFar);
        }`,
    }), { isTracer: true });
    this.edges = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { map: { value: this.target.texture }, uStep: { value: new THREE.Vector2() }, uPixel: { value: 0.001 } },
      transparent: true, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: SCREEN,
      fragmentShader: /* glsl */`
        uniform sampler2D map; uniform vec2 uStep; uniform float uPixel; varying vec2 vUv;
        void main() {
          vec4 here = texture2D(map, vUv);
          float line = 0.0, outline = 0.0, crowd = 0.0, full = step(0.5, abs(here.z));
          for (int i = 0; i < 8; i++) {
            float a = float(i) * 0.7853982;
            vec2 way = vec2(cos(a), sin(a)) * uStep;
            vec4 near = texture2D(map, vUv + way * 0.75), wide = texture2D(map, vUv + way * 1.7), away = texture2D(map, vUv + way * 4.5);
            float other = step(0.5, abs(near.z - here.z));
            float crease = smoothstep(0.55, 1.1, distance(near.xy, here.xy)) * 0.8;
            float gap = smoothstep(0.012, 0.03, abs(near.w - here.w) / max(0.05, min(near.w, here.w) + step(abs(near.z), 0.5) * 9.0));
            line += max(other, max(crease, gap));
            // Silhouette : devant le vide ou loin devant le reste, le trait s'epaissit.
            outline += abs(step(0.5, abs(wide.z)) - full);
            crowd += step(0.5, abs(away.z - here.z)) * step(0.5, abs(away.z)) / 8.0;
          }
          // Pieces plus petites que quelques traits (mains, pieds) : le trait s'efface au lieu de tout noircir.
          float ink = clamp(line / 4.0, 0.0, 1.0) * mix(0.86, 0.34, smoothstep(0.0009, 0.0030, uPixel * (full < 0.5 ? 3.0 : here.w)))
            * mix(1.0, 0.22, smoothstep(0.5, 0.9, crowd)) + clamp(outline / 4.0, 0.0, 1.0) * 0.5;
          gl_FragColor = vec4(0.115, 0.085, 0.075, clamp(ink, 0.0, 0.94));
        }`,
    }));
  }

  // Dessine la passe a la taille voulue, avec la camera telle qu'elle est.
  trace(width, height) {
    const { viewer, target, material } = this, { renderer, scene } = viewer;
    if (target.width !== width || target.height !== height) target.setSize(width, height);
    const off = [];
    const hide = object => { if (object?.visible) { object.visible = false; off.push(object); } };
    for (const object of scene.children) if (object !== viewer.body && object !== viewer.camera) hide(object);
    for (const item of viewer.parts) {
      if (!item) continue;
      if (item.ghost) hide(item.mesh);
      hide(item.veil);
      if (item.traced) continue;
      item.traced = true; // vaut pour toutes les passes de cette vue
      item.mesh.onBeforeRender = (r, s, c, g, used) => { if (used.isTracer) { used.uniforms.uId.value = encode(item.index + 1); used.uniformsNeedUpdate = true; } };
    }
    const { background, overrideMaterial } = scene, before = renderer.getRenderTarget(), shadows = renderer.shadowMap.autoUpdate;
    scene.background = null;
    scene.overrideMaterial = material;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, viewer.camera);
    renderer.setRenderTarget(before);
    renderer.shadowMap.autoUpdate = shadows;
    Object.assign(scene, { background, overrideMaterial });
    for (const object of off) object.visible = true;
  }

  // Contours a l'encre, poses sur l'image deja dessinee.
  draw(width, height, thickness = 1) {
    this.trace(width, height);
    const { renderer } = this.viewer, auto = renderer.autoClear;
    this.edges.material.uniforms.uStep.value.set(thickness / width, thickness / height);
    // Vu de loin, les pieces se serrent : le trait s'allege au lieu de tout noircir.
    this.edges.material.uniforms.uPixel.value = 2 * thickness / this.viewer.camera.projectionMatrix.elements[5] / height;
    renderer.autoClear = false;
    this.edges.render(renderer);
    renderer.autoClear = auto;
  }

  // Pieces visibles : surface occupee, et point le plus a l'interieur de leur plus large plage.
  // Renvoie { index, area, x, y, far } ; x et y de 0 a 1 dans l'image, origine en haut a gauche.
  census(width, height) {
    this.trace(width, height);
    const raw = new Uint16Array(width * height * 4);
    this.viewer.renderer.readRenderTargetPixels(this.target, 0, 0, width, height, raw);
    const half = THREE.DataUtils.fromHalfFloat, ids = new Uint16Array(width * height);
    for (let i = 0; i < ids.length; i++) ids[i] = decode(half(raw[i * 4 + 2]));
    return deepest(ids, width, height).map(({ id, area, at }) => ({
      index: id - 1, area: area / ids.length, x: (at % width + 0.5) / width, y: 1 - (Math.floor(at / width) + 0.5) / height, far: half(raw[at * 4 + 3]),
    }));
  }
}

// Distance au bord de la plage, en deux balayages. Pur : essaye sans carte graphique.
export function deepest(ids, width, height) {
  const far = new Float32Array(ids.length), found = new Map();
  const reach = (i, x, y, dx, dy, cost) => {
    const u = x + dx, v = y + dy;
    if (u < 0 || v < 0 || u >= width || v >= height) return cost;
    const j = v * width + u;
    return ids[j] === ids[i] ? far[j] + cost : cost;
  };
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) far[i] = Math.min(reach(i, x, y, -1, 0, 1), reach(i, x, y, 0, -1, 1), reach(i, x, y, -1, -1, 1.41), reach(i, x, y, 1, -1, 1.41));
  for (let y = height - 1, i = ids.length - 1; y >= 0; y--) for (let x = width - 1; x >= 0; x--, i--) {
    far[i] = Math.min(far[i], reach(i, x, y, 1, 0, 1), reach(i, x, y, 0, 1, 1), reach(i, x, y, 1, 1, 1.41), reach(i, x, y, -1, 1, 1.41));
    const id = ids[i];
    if (!id) continue;
    const seen = found.get(id);
    if (!seen) found.set(id, { id, area: 1, at: i, far: far[i] });
    else { seen.area++; if (far[i] > seen.far) { seen.far = far[i]; seen.at = i; } }
  }
  return [...found.values()].sort((a, b) => b.area - a.area);
}
