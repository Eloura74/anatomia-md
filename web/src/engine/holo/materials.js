// Materiaux du rendu holographique et du rendu rayons X. Purement illustratif : la couleur indique
// toujours le systeme (os, artere, veine, nerf...), aucune information n'est ajoutee au modele.
import * as THREE from 'three';
import { EFFECT_PARS, THIN, THIN_PARS, wave } from '../effects.js';
import { MARK_PARS } from '../materials.js';

const VERTEX = /* glsl */`
#include <clipping_planes_pars_vertex>
#include <skinning_pars_vertex>
varying vec3 vNormalView; varying vec3 vView; varying vec3 vWorld; varying vec3 vObject; ${THIN_PARS}
void main() {
  vec3 objectNormal = normal;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  ${THIN}
  #include <skinning_vertex>
  vObject = position;
  vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
  #include <project_vertex>
  #include <clipping_planes_vertex>
  vNormalView = normalMatrix * objectNormal; vView = -mvPosition.xyz;
}`;

const PARS = /* glsl */`
#include <clipping_planes_pars_fragment>
uniform vec3 uColor; uniform float uSelected; uniform float uHover;
uniform float uTime; uniform float uSweep; uniform float uReveal; uniform float uFreq; uniform float uBand;
varying vec3 vNormalView; varying vec3 vView; varying vec3 vWorld; varying vec3 vObject;
${EFFECT_PARS}
float band(float at, float sharp) { float d = clamp((vWorld.y - at) * sharp, -40.0, 40.0); return exp(-d * d); }
// Une normale nulle (triangle degenere) donnerait un pixel invalide que le halo etalerait sur tout l'ecran.
vec3 unit(vec3 a) { float l = length(a); return l > 1e-6 ? a / l : vec3(0.0, 0.0, 1.0); }
`;

const SOLID = /* glsl */`
${PARS}
${MARK_PARS}
void main() {
  #include <clipping_planes_fragment>
  if (vWorld.y > uReveal) discard;
  vec3 n = unit(vNormalView), v = unit(vView);
  if (!gl_FrontFacing) {
    // Face interieure visible pendant une coupe : hachures, comme sur une planche.
    float hatch = step(0.55, fract((vWorld.x + vWorld.y + vWorld.z) * uFreq * 0.06));
    gl_FragColor = vec4(uColor * (0.16 + 0.20 * hatch) + vec3(0.9, 0.45, 0.08) * uSelected * 0.4, 1.0);
    #include <colorspace_fragment>
    return;
  }
  float facing = min(1.0, abs(dot(n, v)));
  float rim = pow(1.0 - facing, 2.2);
  float light = max(dot(n, normalize(vec3(-0.45, 0.55, 0.70))), 0.0);
  // Le lisere glisse du cyan au violet selon l'angle, comme un reseau holographique.
  vec3 sheen = mix(vec3(0.02, 0.55, 1.0), vec3(0.36, 0.10, 1.0), smoothstep(0.25, 0.95, rim));
  vec3 tint = marked(uColor, vObject);
  vec3 color = tint * (0.05 + 0.20 * light + 0.34 * light * light) + mix(sheen, tint, 0.35) * rim * 1.15;
  float line = 0.5 + 0.5 * sin(vWorld.y * uFreq - uTime * 3.2);
  color *= 0.84 + 0.22 * line * line;
  color += vec3(0.08, 0.55, 0.85) * band(uSweep, uBand * 0.035) * (0.10 + rim);
  color += vec3(0.45, 0.90, 1.0) * band(uReveal, uBand * 0.06);
  vec3 picked = vec3(1.0, 0.30, 0.015) * (0.10 + 0.34 * light + 0.20 * light * light) + vec3(1.0, 0.50, 0.08) * rim * 0.95;
  picked *= 0.90 + 0.10 * line;
  color = mix(color, picked * (1.0 + 0.10 * sin(uTime * 4.5)), uSelected);
  color += vec3(0.10, 0.28, 0.34) * uHover;
  color = mix(color, uGlow.rgb * (0.25 + 0.55 * light + rim), max(0.0, uGlow.a) * 0.7);
  color += mix(uColor, vec3(0.6, 0.9, 1.0), 0.5) * flowWave(vObject) * 0.8;
  gl_FragColor = vec4(color, uAlpha);
  #include <colorspace_fragment>
}`;

const CLEAR = /* glsl */`
${PARS}
uniform float uStrength; uniform float uFade; uniform float uWeight;
void main() {
  #include <clipping_planes_fragment>
  if (vWorld.y > uReveal) discard;
  float facing = min(1.0, abs(dot(unit(vNormalView), unit(vView))));
  float rim = pow(1.0 - facing, 2.0);
  float line = 0.75 + 0.25 * sin(vWorld.y * uFreq - uTime * 3.2);
  vec3 color = mix(uColor, vec3(0.05, 0.60, 1.0), 0.45);
  float alpha = (0.006 + 0.42 * rim * rim) * line * uStrength * uFade * uWeight;
  alpha += band(uSweep, uBand * 0.035) * 0.02;
  alpha = mix(alpha, 0.20 + 0.7 * rim, uSelected) + uHover * 0.12;
  color = mix(color, vec3(1.0, 0.45, 0.04), uSelected);
  float flow = flowWave(vObject);
  color = mix(color, uGlow.rgb, uGlow.a * 0.8) + vec3(0.5, 0.85, 1.0) * flow * 0.6;
  alpha += uGlow.a * (0.10 + 0.3 * rim) + flow * 0.3;
  gl_FragColor = vec4(color, alpha);
  #include <colorspace_fragment>
}`;

// La teinte d'origine est ravivee pour rester reconnaissable sur fond noir.
function vivid(color) {
  const hsl = color.getHSL({}, THREE.SRGBColorSpace);
  return new THREE.Color().setHSL(hsl.h, Math.min(0.92, hsl.s * 1.25 + 0.06), Math.min(0.74, Math.max(0.52, hsl.l * 1.12)), THREE.SRGBColorSpace);
}

function material(fragment, uniforms, planes, extra) {
  return new THREE.ShaderMaterial({
    uniforms, vertexShader: VERTEX, fragmentShader: fragment, clipping: true, clippingPlanes: planes, ...extra,
  });
}

// surface : opaque et ombree (le relief reste lisible). see-through : contours lumineux additifs.
export function holoMaterial(item, { kind, shared, planes, strength, fade, weight = 1 }) {
  const state = item.solid.userData.uniforms; // selection et survol sont communs a tous les rendus
  const uniforms = {
    uColor: { value: vivid(item.solid.color) }, uSelected: state.uSelected, uHover: state.uHover, ...shared,
    uGlow: state.uGlow, uFlow: state.uFlow, uAlpha: state.uAlpha, uThin: state.uThin, ...wave,
  };
  Object.assign(uniforms, { uMarkAt: state.uMarkAt, uMarkSize: state.uMarkSize });
  if (kind === 'surface') return material(SOLID, uniforms, planes, { side: THREE.DoubleSide });
  Object.assign(uniforms, { uStrength: strength, uFade: fade, uWeight: { value: weight } });
  return material(CLEAR, uniforms, planes, {
    transparent: true, depthWrite: false, depthTest: kind !== 'xray', side: THREE.FrontSide, blending: THREE.AdditiveBlending,
  });
}
