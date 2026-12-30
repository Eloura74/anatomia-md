// Materiaux du rendu classique : surfaces anatomiques et verre translucide.
import * as THREE from 'three';
import { EFFECT_PARS, FLEX, FLEX_PARS, partUniforms, wave } from './effects.js';

// Qualite Ultra : relief fin, humidite et lumiere diffusee dans les tissus. Un effet visuel, pas un detail anatomique du modele.
// uInk : rendu « Gravure », uInkScale : taille des traits, en pixels.
export const tissue = { uFine: { value: 0 }, uInk: { value: 0 }, uInkScale: { value: 1 } };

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
  { color: '#a5695c', rough: 0.58 },              // areole, mamelon (corps feminin)
  { color: '#7c9a58', rough: 0.46 },              // noeud lymphatique : vert de convention
];

// Cheveux et sourcils des deux corps.
const HAIR = { color: '#4b3426', rough: 0.55 };

export const MARK_PARS = /* glsl */`
// Teintes locales de la peau dessinee et des yeux : centre, rayons, nature (0 areole, 1 levres, 2 iris, 3 pupille).
uniform vec4 uMarkAt[4]; uniform vec3 uMarkSize[4];
vec3 marked(vec3 base, vec3 at) {
  for (int i = 0; i < 4; i++) {
    if (uMarkSize[i].x <= 0.0) continue;
    float d = length((at - uMarkAt[i].xyz) / uMarkSize[i]), k = uMarkAt[i].w;
    vec3 tone = k < 0.5 ? base * vec3(0.62, 0.42, 0.38) : k < 1.5 ? base * vec3(0.86, 0.50, 0.47) : k < 2.5 ? vec3(0.085, 0.045, 0.02) : vec3(0.004);
    base = mix(base, tone, (k < 1.5 ? smoothstep(1.0, 0.6, d) * 0.8 : smoothstep(1.0, 0.88, d)));
  }
  return base;
}
`;
export const markUniforms = marks => ({
  uMarkAt: { value: [0, 1, 2, 3].map(i => new THREE.Vector4(...(marks?.[i] ? [...marks[i].slice(0, 3), marks[i][6]] : [0, 0, 0, 0]))) },
  uMarkSize: { value: [0, 1, 2, 3].map(i => new THREE.Vector3(...(marks?.[i]?.slice(3, 6) || [0, 0, 0]))) },
});

const SURFACE_PARS = /* glsl */`
uniform vec3 uAxis;
uniform float uFiber;
uniform float uGrain;
uniform float uFine; uniform float uWet; uniform vec3 uBleed;
uniform float uSelected;
uniform float uHover;
uniform vec3 uCapColor;
uniform float uGone;
varying vec3 vObject;
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;

// Relief : hauteur lue dans le meme bruit que la teinte, effacee quand elle deviendrait plus fine qu'un pixel.
const RELIEF_PARS = /* glsl */`
float reliefAt(vec3 p) {
  float h = noise3(p * 420.0) * 0.5 + noise3(p * 1100.0) * 0.22;
  if (uFiber > 0.0) { float along = dot(p, uAxis); vec3 across = p - along * uAxis; h = mix(h, noise3(across * 900.0 + uAxis * along * 30.0), 0.75 * min(1.0, uFiber)); }
  return h;
}
vec3 relief(vec3 n, vec3 view, vec3 at) {
  float size = length(fwidth(at)), keep = clamp(1.0 - size * 900.0, 0.0, 1.0);
  if (keep <= 0.0) return n;
  vec3 dx = dFdx(-view), dy = dFdy(-view), rx = cross(dy, n), ry = cross(n, dx);
  float h = reliefAt(at), hx = reliefAt(at + dFdx(at)) - h, hy = reliefAt(at + dFdy(at)) - h, det = dot(dx, rx);
  vec3 slope = sign(det) * (hx * rx + hy * ry);
  return normalize(abs(det) * n - slope * 0.00042 * keep * uFine);
}
`;

// Teinte variee, stries le long du plus grand axe (illustratif, pas histologique).
const SURFACE_COLOR = /* glsl */`
#include <color_fragment>
{
  diffuseColor.rgb = marked(diffuseColor.rgb, vObject);
  // Au-dela de 1,5 la lueur repeint la piece : la couleur reste lisible sur les surfaces claires.
  diffuseColor.rgb = mix(diffuseColor.rgb, uGlow.rgb * 0.55, 0.9 * step(1.5, uGlow.a));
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
  totalEmissiveRadiance += uGlow.rgb * min(uGlow.a, 1.4) * (0.22 + rim * (uGlow.a < 1.5 ? 1.1 : 0.25));
  totalEmissiveRadiance += mix(diffuseColor.rgb, vec3(1.0), 0.45) * flowWave(vObject) * 0.85;
}
`;

// Lumiere qui penetre sous la surface : le terminateur est adouci et teinte. Deuxieme reflet, net, des surfaces humides.
const TISSUE_LIGHT = /* glsl */`
#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
if (uFine > 0.0) {
  vec3 toKey = directionalLights[0].direction;
  float d = dot(normal, toKey), soft = clamp((d + 0.42) / 1.42, 0.0, 1.0);
  reflectedLight.directDiffuse += diffuseColor.rgb * uBleed * directionalLights[0].color * (soft * soft - clamp(d, 0.0, 1.0)) * step(0.0, soft * soft - clamp(d, 0.0, 1.0)) * 0.55 * uFine;
  float gloss = pow(clamp(dot(normal, normalize(toKey + normalize(vViewPosition))), 0.0, 1.0), 180.0);
  reflectedLight.directSpecular += directionalLights[0].color * gloss * uWet * 0.5 * uFine;
}
#endif
`;

// Piece translucide : le bord porte la matiere, le centre laisse voir. Un voile uniforme donnerait un aspect de brouillard.
const GLASSY = /* glsl */`
if (uAlpha < 0.999) {
  float edge = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
  diffuseColor.a = clamp(uAlpha * mix(0.34, 1.75, edge * edge), 0.0, 1.0);
}
#include <opaque_fragment>
`;

// Gravure : la teinte est posee a plat, l'ombre est faite de traits qui suivent la forme et s'epaississent dans le sombre.
// Les traits courent le long des fibres pour les muscles, autour de la piece pour le reste. Style de dessin, pas une donnee.
const INK_PARS = /* glsl */`
uniform float uInk; uniform float uInkScale; uniform float uCut;
const vec3 PAPER = vec3(0.968, 0.943, 0.890);
// Traits d'ecartement constant a l'ecran : la trame double ou se divise quand on s'approche.
float strokes(float c, float weight) {
  float px = max(fwidth(c), 1e-7), level = log2(4.6 * uInkScale * px), period = exp2(floor(level)), blend = fract(level);
  float a = (0.5 - abs(fract(c / (period * 2.0)) - 0.5)) * period * 2.0 / px, b = (0.5 - abs(fract(c / (period * 2.0) + 0.5) - 0.5)) * period * 2.0 / px;
  float w = weight * uInkScale, soft = 0.75;
  return max(1.0 - smoothstep(w - soft, w + soft, a), (1.0 - smoothstep(w - soft, w + soft, b)) * (1.0 - smoothstep(0.35, 0.95, blend)));
}
vec3 engraved(float lit, vec3 base, vec3 at, float facing) {
  float tone = smoothstep(-0.25, 0.88, lit);
  vec3 flat_ = pow(base, vec3(1.0 / 2.2));
  // Aquarelle : la teinte se pose en transparence sur le papier, plus dense dans l'ombre.
  vec3 wash = PAPER * mix(vec3(1.0), min(flat_ * 1.28, vec3(1.0)), mix(0.78, 0.50, tone));
  vec3 one = vec3(0.22, 0.96, 0.17), two = vec3(0.92, -0.2, 0.33);
  if (uFiber > 0.3) { one = normalize(cross(uAxis, abs(uAxis.y) < 0.8 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))); two = cross(uAxis, one); }
  vec3 n = normalize(cross(dFdx(at), dFdy(at)));
  // Une famille de plans ne marque pas une surface qui lui est parallele : l'autre prend le relais.
  float along = smoothstep(0.62, 0.86, abs(dot(n, one)));
  float dark = 1.0 - tone, weight = mix(-0.7, 1.6, smoothstep(0.10, 1.0, dark));
  float ink = mix(strokes(dot(at, one), weight), strokes(dot(at, two), weight), along);
  ink = max(ink, strokes(dot(at, normalize(one + two)), mix(-0.9, 1.0, smoothstep(0.66, 1.0, dark))));
  ink = max(ink, (1.0 - smoothstep(0.10, 0.30, facing)) * 0.75);
  return mix(wash, mix(vec3(0.115, 0.085, 0.075), flat_ * 0.35, 0.45), ink * 0.88);
}
`;

// Faces arriere visibles pendant une coupe : la matiere est dessinee dans le plan de coupe, la ou le regard le traverse.
// Fascicules du muscle, mailles de l'os, grain des organes : aspect illustratif, calcule, pas une histologie.
const CAP_PARS = /* glsl */`
vec2 cells(vec3 p) {
  vec3 i = floor(p), f = fract(p); float a = 9.0, b = 9.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z)), o = vec3(hash3(i + g), hash3(i + g + 17.3), hash3(i + g + 41.7));
    float d = length(g + o * 0.85 - f);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return vec2(a, b);
}
// La matiere d'une section, au point at (repere de la piece) ; size : taille d'un pixel a cet endroit.
vec3 matter(vec3 base, vec3 at, float size) {
  float broad = noise3(at * 70.0) - 0.5;
  if (uCut > 1.5 && uCut < 2.5) {
    float web = noise3(at * 900.0) * 0.6 + noise3(at * 2100.0) * 0.4, keep = 1.0 - smoothstep(0.0004, 0.0013, size);
    base *= 1.62 + broad * 0.16;
    base = mix(base, base * vec3(0.66, 0.50, 0.42), smoothstep(0.52, 0.34, web) * keep * 0.8);
  } else if (uCut > 0.5 && uCut < 1.5) {
    vec3 across = at - uAxis * dot(at, uAxis) * 0.9;
    vec3 bent = across + (vec3(noise3(at * 160.0), noise3(at * 160.0 + 9.0), noise3(at * 160.0 + 19.0)) - 0.5) * 0.004;
    vec2 big = cells(bent * 330.0), thin = cells(bent * 900.0);
    float keep = 1.0 - smoothstep(0.0005, 0.0014, size), fine = 1.0 - smoothstep(0.0002, 0.0006, size);
    base *= 1.16 + broad * 0.45 + (noise3(at * 420.0) - 0.5) * 0.22;
    base = mix(base, base * vec3(1.7, 1.75, 1.7) + 0.012, (1.0 - smoothstep(0.0, 0.10, big.y - big.x)) * keep * (0.35 + broad * 0.5));
    base = mix(base, base * 0.78, (1.0 - smoothstep(0.0, 0.14, thin.y - thin.x)) * fine * 0.5);
  } else {
    float grain = noise3(at * 340.0) * 0.6 + noise3(at * 900.0) * 0.4 - 0.5;
    base *= 1.10 + broad * 0.28 + grain * 0.34 * (1.0 - smoothstep(0.001, 0.003, size));
  }
  return base;
}
vec3 section(vec3 base) {
#if NUM_CLIPPING_PLANES > 0
  vec4 plane = clippingPlanes[0]; vec3 ray = -vViewPosition;
  float s = -plane.w / dot(ray, plane.xyz);
  if (s <= 0.0 || s > 1.0) return base;
  vec3 at = vObject + (vec4(ray * (s - 1.0), 0.0) * viewMatrix).xyz;
  float size = length(fwidth(at)), light = 0.80 + 0.34 * clamp(dot(-plane.xyz, normalize(vec3(-0.45, 0.5, 0.74))), 0.0, 1.0);
  return matter(base, at, size) * light;
#else
  return base;
#endif
}
`;
// Section pleine (engine/caps.js) : la meme matiere, dessinee dans le plan de coupe.
const NOISE = SURFACE_PARS.slice(SURFACE_PARS.indexOf('float hash3'));
const MATTER = CAP_PARS.slice(CAP_PARS.indexOf('vec2 cells'), CAP_PARS.indexOf('vec3 section'));
export const CAP_SHADER = {
  vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    uniform vec3 uPlaneDepth; uniform vec3 uCapColor; uniform vec3 uAxis; uniform vec3 uShift; uniform vec3 uNormal; uniform float uCut; uniform float uSelected; uniform float uHover; varying vec3 vAt;
    ${NOISE}
    ${MATTER}
    void main() {
      vec3 at = vAt - uShift, base = matter(uCapColor, at, length(fwidth(at)));
      vec3 n = normalize((viewMatrix * vec4(-uNormal, 0.0)).xyz);
      base *= 0.86 + 0.30 * clamp(dot(n, normalize(vec3(-0.45, 0.5, 0.74))), 0.0, 1.0);
      base = mix(base, vec3(0.02, 0.62, 0.52), uSelected * 0.55);
      base += vec3(0.05, 0.09, 0.09) * uHover;
      gl_FragColor = vec4(base, 1.0);
      // Profondeur du plan, lue dans la position a l'ecran : la meme au bit pres pour toutes les pieces, l'ordre de dessin les departage.
      gl_FragDepth = clamp(dot(uPlaneDepth, vec3(gl_FragCoord.xy, 1.0)), 0.0, 1.0);
      #include <colorspace_fragment>
    }`,
};

// Dissolution d'une piece qu'on retire (uGone de 0 a 1), par grains de quelques millimetres.
const DISSOLVE = /* glsl */`
#include <clipping_planes_fragment>
if (uGone > 0.0 && noise3(vObject * 140.0) * 0.65 + noise3(vObject * 420.0) * 0.35 < mix(0.12, 0.88, uGone)) discard;
`;
// Qui l'emporte quand deux sections se chevauchent : os, cartilage, vaisseaux, organes, muscles, peau.
export const RANK = { 2: 6, 3: 5, 5: 4, 6: 4, 7: 4, 4: 3, 17: 4, 1: 1, 0: 0 };
const SURFACE_END = /* glsl */`
if (!gl_FrontFacing) {
  vec3 cap = uInk > 0.5 ? uCapColor : section(uCapColor);
  if (uInk > 0.5) {
    float line = strokes((gl_FragCoord.x + gl_FragCoord.y) * 0.01, 0.35);
    gl_FragColor = vec4(mix(mix(PAPER, pow(uCapColor, vec3(1.0 / 2.2)), 0.62), vec3(0.115, 0.085, 0.075), line * 0.55), 1.0);
  } else gl_FragColor = linearToOutputTexel(vec4(cap, 1.0));
} else if (uInk > 0.5) {
  vec3 base = marked(diffuse, vObject);
  base = mix(base, uGlow.rgb * 0.8, clamp(uGlow.a, 0.0, 1.0) * 0.75);
  base = mix(base, vec3(0.0, 0.42, 0.36), uSelected * 0.8);
  base = mix(base, vec3(0.35, 0.55, 0.60), uHover * 0.35);
  gl_FragColor.rgb = engraved(dot(normalize(normal), directionalLights[0].direction), base, vObject, abs(dot(normalize(normal), normalize(vViewPosition))));
}
#include <dithering_fragment>
`;

// Humidite et teinte de la lumiere diffusee, par categorie : peau, muscle, os, cartilage, tendon, artere, veine, nerf, encephale, coeur…
const WET = [0.12, 0.35, 0.04, 0.55, 0.3, 0.6, 0.55, 0.35, 0.55, 0.75, 0.85, 0.5, 0.8, 0.8, 0.7, 0.2, 0.2, 0.5];
const BLEED = [[1.5, 0.55, 0.4], [1.3, 0.4, 0.32], [1.05, 0.95, 0.8], [0.9, 1, 1.05], [1.1, 1, 0.85], [1.4, 0.35, 0.3], [0.6, 0.7, 1.3], [1.1, 1, 0.7], [1.3, 0.7, 0.6], [1.4, 0.4, 0.34], [1.3, 0.45, 0.35], [1.35, 0.7, 0.65], [1.3, 0.5, 0.4], [1.2, 0.5, 0.7], [1.35, 0.65, 0.5], [1, 0.9, 0.8], [1.4, 0.6, 0.5], [0.8, 1.3, 0.6]];

export function surfaceMaterial(part, axis, planes) {
  const look = /\bhairs$|^set of eyebrows$/.test(part.en) ? HAIR : LOOKS[part.cat] || LOOKS[15];
  const material = new THREE.MeshStandardMaterial({
    color: look.color, roughness: look.rough, metalness: 0, side: THREE.DoubleSide, dithering: true,
    clippingPlanes: planes,
  });
  decorate(material, { ...look, wet: WET[part.cat], bleed: BLEED[part.cat], cut: part.cat === 1 ? 1 : part.cat === 2 ? 2 : 0 }, axis);
  Object.assign(material.userData.uniforms, markUniforms(part.marks));
  return material;
}

// Ajoute teinte variee, stries, liseres, surbrillance et teinte de coupe a un materiau standard.
export function decorate(material, look, axis, extra) {
  const uniforms = {
    uAxis: { value: axis }, uFiber: { value: look.fiber || 0 }, uGrain: { value: look.grain || 0 },
    uWet: { value: look.wet ?? 0.45 }, uBleed: { value: new THREE.Vector3(...(look.bleed || [1.2, 0.75, 0.6])) },
    uCut: { value: look.cut ?? (look.fiber ? 1 : 0) }, uSelected: { value: 0 }, uHover: { value: 0 },
    uGone: { value: 0 },
    uCapColor: { value: new THREE.Color(material.color).multiplyScalar(0.55) },
    ...partUniforms(), ...markUniforms(),
  };
  material.userData.uniforms = uniforms;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, wave, tissue);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObject; ' + FLEX_PARS)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObject = position; ' + FLEX);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + SURFACE_PARS + RELIEF_PARS + MARK_PARS + EFFECT_PARS + INK_PARS)
      .replace('#include <clipping_planes_fragment>', DISSOLVE)
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + CAP_PARS)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (uFine > 0.0) normal = relief(normal, vViewPosition, vObject);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, roughnessFactor * (1.0 - 0.38 * uWet), uFine);')
      .replace('#include <lights_fragment_end>', TISSUE_LIGHT)
      .replace('#include <opaque_fragment>', GLASSY)
      .replace('#include <color_fragment>', SURFACE_COLOR)
      .replace('#include <emissivemap_fragment>', SURFACE_LIGHT)
      .replace('#include <dithering_fragment>', SURFACE_END);
    extra?.(shader);
  };
  material.customProgramCacheKey = () => extra ? 'anatomia-organe' : 'anatomia-surface';
  return material;
}

// Contours denses, centre clair (aspect radiographique) : un materiau par couche.
export function glassMaterial(layer, { planes, fade, lift, skin = 0.55 }) {
  const tints = ['#d9b7a4', '#c4766c', '#cfd9e6', '#d9605a', '#6d8fe0', '#e0c566', '#c99b93', '#b9a69c', '#cfd9e6', '#9cc47e'];
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.FrontSide, clipping: true, clippingPlanes: planes,
    uniforms: { uColor: { value: new THREE.Color(tints[layer]) }, uStrength: { value: layer === 0 ? skin : layer === 1 ? 0.55 : 0.85 }, uFade: fade, uLift: lift },
    vertexShader: /* glsl */`
      #include <clipping_planes_pars_vertex>
      #include <skinning_pars_vertex>
      varying vec3 vNormalView; varying vec3 vView;
      void main() {
        vec3 objectNormal = normal;
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        #include <project_vertex>
        #include <clipping_planes_vertex>
        vNormalView = normalize(normalMatrix * objectNormal); vView = -mvPosition.xyz;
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
