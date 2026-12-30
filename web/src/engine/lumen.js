// Rendu « Lumiere » : enveloppe de verre bleu, organes et vaisseaux qui rayonnent. Chaque teinte designe un systeme.
// Illustratif : l'eclat ne mesure rien, et les filaments sont un motif, pas une structure du modele.
import * as THREE from 'three';
import { EFFECT_PARS, FLEX, FLEX_PARS, wave } from './effects.js';

// Par categorie (ordre de materials.js) : coeur et lisere de la couleur, fond, eclat du lisere, sa finesse, filaments.
// solid : piece pleine ; sinon lumiere qui s'ajoute, comme du verre.
const LIGHTS = [
  { core: '#0b2f8a', rim: '#5fb8ff', base: 0.022, edge: 1.0, sharp: 2.6, web: 0 },                  // peau
  { core: '#7a1020', rim: '#ff5a48', base: 0.03, edge: 0.42, sharp: 2.2, web: 0.05 },               // muscle
  { core: '#1d4a80', rim: '#a8d8ff', base: 0.07, edge: 0.95, sharp: 2.0, web: 0 },                  // os
  { core: '#1d6a80', rim: '#9af0ff', base: 0.03, edge: 0.4, sharp: 2.0, web: 0 },                   // cartilage
  { core: '#31506e', rim: '#cfe6ff', base: 0.02, edge: 0.3, sharp: 2.2, web: 0 },                   // ligament
  { core: '#ff2406', rim: '#ffb469', base: 0.5, edge: 0.95, sharp: 1.6, web: 0.15, solid: true },   // artere
  { core: '#2a2cff', rim: '#a48dff', base: 0.42, edge: 0.85, sharp: 1.6, web: 0.12, solid: true },  // veine
  { core: '#1a9a4c', rim: '#d6ff86', base: 0.45, edge: 0.9, sharp: 1.6, web: 0.2, solid: true },    // nerf
  { core: '#3b1590', rim: '#ff8fd6', base: 0.16, edge: 0.7, sharp: 1.7, web: 0.5, solid: true },    // encephale
  { core: '#d01c18', rim: '#ffcf7d', base: 0.42, edge: 1.35, sharp: 1.5, web: 0.65, solid: true, own: true }, // coeur
  { core: '#7a0f34', rim: '#ff6680', base: 0.08, edge: 0.75, sharp: 2.0, web: 0.18 },                 // foie
  { core: '#4a16a0', rim: '#ff78e2', base: 0.05, edge: 0.95, sharp: 2.0, web: 0.3 },               // poumon
  { core: '#a03010', rim: '#ff9a52', base: 0.16, edge: 0.85, sharp: 1.8, web: 0.2 },                // rein
  { core: '#5a1296', rim: '#c66bff', base: 0.08, edge: 0.6, sharp: 2.0, web: 0.1 },                 // rate
  { core: '#8a1c66', rim: '#ff94c4', base: 0.09, edge: 0.85, sharp: 1.9, web: 0.2 },               // digestif, autres organes
  { core: '#2c4f78', rim: '#a8ccff', base: 0.03, edge: 0.3, sharp: 2.0, web: 0 },                   // non classe
  null,                                                                                             // 16 : areole, lue comme la peau
  { core: '#2f7a1e', rim: '#c8ff9a', base: 0.3, edge: 0.85, sharp: 1.7, web: 0.1, solid: true },    // noeud lymphatique
];

const VERTEX = /* glsl */`
#include <clipping_planes_pars_vertex>
#include <skinning_pars_vertex>
varying vec3 vNormalView; varying vec3 vView; varying vec3 vWorld; varying vec3 vObject; ${FLEX_PARS}
void main() {
  vec3 objectNormal = normal;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  ${FLEX}
  #include <skinning_vertex>
  vObject = position;
  vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
  #include <project_vertex>
  #include <clipping_planes_vertex>
  vNormalView = normalMatrix * objectNormal; vView = -mvPosition.xyz;
}`;

const FRAGMENT = /* glsl */`
#include <clipping_planes_pars_fragment>
uniform vec3 uCore; uniform vec3 uRim; uniform float uBase; uniform float uEdge; uniform float uSharp; uniform float uWeb; uniform float uOwn; uniform float uFlowLive;
uniform float uPower; uniform float uSelected; uniform float uHover; uniform float uTime; uniform float uReveal; uniform float uBand; uniform float uFade;
varying vec3 vNormalView; varying vec3 vView; varying vec3 vWorld; varying vec3 vObject;
${EFFECT_PARS}
vec3 unit(vec3 a) { float l = length(a); return l > 1e-6 ? a / l : vec3(0.0, 0.0, 1.0); }
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float thread(vec3 p) { return pow(1.0 - abs(2.0 * noise(p) - 1.0), 9.0); }
void main() {
  #include <clipping_planes_fragment>
  if (vWorld.y > uReveal) discard;
  vec3 n = unit(vNormalView), v = unit(vView);
  float facing = min(1.0, abs(dot(n, v)));
  float rim = pow(1.0 - facing, uSharp);
  float top = 0.72 + 0.28 * dot(n, normalize(vec3(-0.35, 0.75, 0.55)));
  vec3 color = mix(uCore, uRim, smoothstep(0.05, 0.85, rim)) * (uBase * top + uEdge * rim);
  float web = 0.0;
  if (uWeb > 0.0) {
    vec3 drift = vec3(0.0, uTime * 0.25, 0.0);
    web = thread(vObject * 70.0 + drift) + 0.6 * thread(vObject * 165.0 - drift);
    color += mix(uRim, vec3(1.0, 0.85, 0.65), 0.35) * web * uWeb * (0.35 + 0.65 * rim);
  }
  // La lueur d'une animation remplace la teinte ; le coeur garde la sienne et s'avive.
  float lit = clamp(uGlow.a, 0.0, 1.0);
  vec3 glow = uGlow.rgb * (0.10 + uBase * 0.9 + uEdge * rim * 1.1 + web * uWeb * 0.6) * (0.6 + 0.6 * uGlow.a);
  color = mix(color, uOwn > 0.5 ? color * (1.0 + 0.35 * lit) : glow, lit * (uOwn > 0.5 ? 1.0 : 0.85));
  color *= 1.0 + 0.9 * clamp(uGlow.a, -1.0, 0.0); // intensite negative : piece mise en retrait
  color += mix(uRim, vec3(1.0, 0.9, 0.75), 0.5) * flowWave(vObject) * 0.35 * step(0.02, uBase);
  // Onde de pouls : un front part du coeur a chaque battement.
  float front = exp(-pow((distance(vObject, uFlowOrigin) - uBeat * uBeatSpeed) * 17.0, 2.0)) * uLive * uFlowLive;
  color += vec3(1.0, 0.62, 0.30) * front * 0.7; // au-dela, le halo blanchit tout le thorax a chaque battement
  color *= 1.0 + uOwn * uLive * 0.4 * exp(-pow((uBeat - 0.03) * 9.0, 2.0));
  color += vec3(0.5, 0.85, 1.0) * exp(-pow(clamp((vWorld.y - uReveal) * uBand * 0.05, -20.0, 20.0), 2.0)) * 0.8;
  color = mix(color, vec3(1.0, 0.80, 0.45) * (0.22 + 1.1 * rim), uSelected);
  color += vec3(0.25, 0.45, 0.55) * uHover * (0.2 + rim);
  #ifdef SOLID
    gl_FragColor = vec4(color, mix(1.0, uAlpha, 0.75));
  #else
    gl_FragColor = vec4(color * mix(uAlpha, 1.0, 0.35) * uPower * mix(uFade, 1.0, uSelected), 1.0);
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ghost : simple repere, plus discret, sauf la peau qui dessine toujours la silhouette.
export function lumenMaterial(item, cat, { ghost, shared, planes, fade, crowd }) {
  const look = LIGHTS[cat === 16 ? 0 : cat] || LIGHTS[15], state = item.solid.userData.uniforms, skin = cat === 0 || cat === 16;
  const solid = look.solid && !ghost, color = c => ({ value: new THREE.Color(c) });
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, clipping: true, clippingPlanes: planes, defines: solid ? { SOLID: 1 } : {},
    uniforms: {
      uCore: color(look.core), uRim: color(look.rim), uBase: { value: ghost && !skin ? 0 : look.base }, uEdge: { value: look.edge },
      uSharp: { value: look.sharp }, uWeb: { value: ghost ? 0 : look.web }, uOwn: { value: look.own && !ghost ? 1 : 0 },
      uPower: skin ? { value: 1 } : ghost ? { value: 0.3 } : crowd, uFade: skin ? { value: 1 } : fade,
      uSelected: state.uSelected, uHover: state.uHover, uGlow: state.uGlow, uFlow: state.uFlow, uAlpha: state.uAlpha, uFlex: state.uFlex, uBelly: state.uBelly, uThin: state.uThin,
      uFlowLive: { value: cat === 5 ? 1 : 0 }, ...shared, ...wave,
    },
    transparent: !solid, depthWrite: !!solid, side: solid ? THREE.DoubleSide : THREE.FrontSide,
    blending: solid ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
  material.userData.keep = !solid; // toujours translucide : les animations n'y touchent pas
  return material;
}

// Peau : seule sa face la plus proche est dessinee. Sans ce voile de profondeur, ses replis internes brilleraient aussi.
export function skinVeil(item, planes) {
  if (item.veil) return;
  item.veil = new THREE.Mesh(item.mesh.geometry, new THREE.MeshBasicMaterial({ transparent: true, colorWrite: false, side: THREE.FrontSide, clippingPlanes: planes }));
  item.veil.renderOrder = 8;
  item.veil.raycast = () => {};
  item.mesh.add(item.veil);
}

// Fond : nuit profonde, halo bleu derriere le sujet.
export function lumenBackdrop() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 640;
  const g = canvas.getContext('2d');
  g.fillStyle = '#01030a'; g.fillRect(0, 0, 1024, 640);
  for (const [x, y, r, c] of [[512, 300, 520, 'rgba(18,62,132,.62)'], [420, 250, 260, 'rgba(60,40,130,.22)'], [640, 380, 300, 'rgba(10,90,140,.20)']]) {
    const halo = g.createRadialGradient(x, y, 0, x, y, r);
    halo.addColorStop(0, c); halo.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = halo; g.fillRect(0, 0, 1024, 640);
  }
  // Grain leger : sans lui, un degrade aussi sombre se voit en bandes.
  const image = g.getImageData(0, 0, 1024, 640);
  for (let i = 0; i < image.data.length; i += 4) { const d = (Math.random() - 0.5) * 4; for (let k = 0; k < 3; k++) image.data[i + k] += d; }
  g.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
