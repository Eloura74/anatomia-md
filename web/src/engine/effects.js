// Effets animes sur les pieces : lueur, onde qui parcourt les vaisseaux, mouvement et transparence.
// Un seul jeu d'uniformes par piece, partage par tous les rendus (classique, hologramme, rayons X).
import * as THREE from 'three';

// Commun a toutes les pieces : une seule animation joue a la fois.
export const wave = {
  uFlowOrigin: { value: new THREE.Vector3() },
  uFlowTime: { value: 0 },
  uFlowFreq: { value: 60 }, // ondes par metre (x 2 pi)
  uLive: { value: 0 },       // 1 : le coeur bat
  uBeat: { value: 0 },       // secondes depuis le battement
  uBeatSpeed: { value: 1.7 },// metres par seconde, ralenti pour etre visible
  uPixel: { value: 0 },      // taille d'un pixel, en metres, a un metre de l'oeil
};

export const partUniforms = () => ({
  uGlow: { value: new THREE.Vector4(0, 0, 0, 0) }, // couleur et intensite
  uFlow: { value: 0 },                            // +1 : l'onde s'eloigne de l'origine, -1 : elle y revient
  uAlpha: { value: 1 },
  uFlex: { value: 0 },                            // contraction : le ventre du muscle s'epaissit (illustratif)
  uThin: { value: new THREE.Vector2(0, 0) },      // piece tres fine : demi-epaisseur reelle, et minimum a l'ecran en pixels
  uBelly: { value: new THREE.Vector4(0, 0, 0, 1) }, // milieu du muscle et demi-longueur
});
// Un nerf d'un millimetre disparaitrait vu de loin : il garde une largeur minimale a l'ecran, sans effet des qu'on s'approche.
export const THIN_PARS = 'uniform vec2 uThin; uniform float uPixel;';
export const THIN = 'if (uThin.y > 0.0) transformed += objectNormal * clamp(-(modelViewMatrix * vec4(position, 1.0)).z * uPixel * uThin.y - uThin.x, 0.0, 0.005);';
export const FLEX_PARS = `uniform float uFlex; uniform vec4 uBelly; ${THIN_PARS}`;
export const FLEX = 'if (uFlex > 0.0) { float far_ = min(1.0, distance(position, uBelly.xyz) / uBelly.w); transformed += objectNormal * uFlex * 0.0055 * (1.0 - far_ * far_); }'
  + ` ${THIN}`;

export const EFFECT_PARS = /* glsl */`
uniform vec4 uGlow; uniform float uFlow; uniform float uAlpha;
uniform vec3 uFlowOrigin; uniform float uFlowTime; uniform float uFlowFreq; uniform float uLive; uniform float uBeat; uniform float uBeatSpeed;
float flowWave(vec3 at) {
  if (uFlow == 0.0) return 0.0;
  float phase = distance(at, uFlowOrigin) * uFlowFreq - uFlowTime * 7.0 * sign(uFlow);
  return pow(0.5 + 0.5 * sin(phase), 6.0) * abs(uFlow);
}
`;

const WHITE = new THREE.Vector3(1, 1, 1);

// effect : { glow: [r, g, b, a], flow, alpha, scale: Vector3, shift: Vector3 }
export function setEffect(item, effect) {
  const u = item.solid.userData.uniforms;
  u.uGlow.value.set(...effect.glow);
  u.uFlow.value = effect.flow;
  u.uAlpha.value = effect.alpha;
  u.uFlex.value = effect.flex || 0;
  const { mesh, center, offset } = item;
  mesh.scale.copy(effect.scale);
  // L'agrandissement se fait autour du centre de la piece, pas de l'origine du monde.
  mesh.position.copy(center).multiply(WHITE.clone().sub(effect.scale)).add(offset).add(effect.shift);
  const see = effect.alpha < 0.999, material = mesh.material;
  if (material.userData.keep) return;
  if (material.userData.seeThrough !== see && (see || material.userData.seeThrough)) {
    material.userData.seeThrough = see;
    material.transparent = see;
    material.depthWrite = !see;
    material.needsUpdate = true;
  }
  if (!material.isShaderMaterial) material.opacity = effect.alpha;
  if (see) mesh.renderOrder = 3;
}

export const rest = () => ({ glow: [0, 0, 0, 0], flow: 0, alpha: 1, scale: new THREE.Vector3(1, 1, 1), shift: new THREE.Vector3() });

export function clearEffects(viewer) {
  for (const item of viewer.parts) {
    if (!item) continue;
    setEffect(item, rest());
    // Les materiaux des autres rendus ont pu etre rendus translucides eux aussi.
    for (const material of [item.solid, ...Object.values(item.holo || {})]) {
      if (!material.userData.seeThrough) continue;
      material.userData.seeThrough = false;
      material.transparent = false;
      material.depthWrite = true;
      if (!material.isShaderMaterial) material.opacity = 1;
      material.needsUpdate = true;
    }
    if (viewer.order) viewer.order(item, item.index); else item.mesh.renderOrder = item.ghost ? 2 : 0;
  }
  viewer.invalidate();
}
