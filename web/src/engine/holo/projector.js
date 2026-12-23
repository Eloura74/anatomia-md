// Le projecteur : anneaux au sol, cone de lumiere et poussieres. Decor, sans valeur anatomique.
import * as THREE from 'three';

const additive = (uniforms, vertexShader, fragmentShader) => new THREE.ShaderMaterial({
  uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
});
const PASS = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export function createProjector(shared) {
  const group = new THREE.Group();

  const disc = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), additive({ uTime: shared.uTime }, PASS, /* glsl */`
    uniform float uTime; varying vec2 vUv;
    float ring(float r, float at, float w) { return smoothstep(w, 0.0, abs(r - at)); }
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p), a = r > 1e-5 ? atan(p.y, p.x) / 6.28318 : 0.0;
      if (r > 1.0) discard;
      float ticks = step(0.82, fract((a + uTime * 0.012) * 90.0)) * ring(r, 0.90, 0.035);
      float arcs = ring(r, 0.74, 0.006) * step(0.35, fract((a - uTime * 0.035) * 3.0));
      float inner = ring(r, 0.55, 0.004) * step(0.5, fract((a + uTime * 0.06) * 8.0));
      float pulse = ring(r, fract(uTime * 0.16), 0.05) * (1.0 - fract(uTime * 0.16)) * 0.35;
      float core = pow(1.0 - r, 2.6) * 0.30;
      float light = ticks * 0.55 + arcs * 0.7 + inner * 0.45 + ring(r, 0.965, 0.004) * 0.6 + pulse + core;
      gl_FragColor = vec4(vec3(0.03, 0.55, 0.95) * light, 1.0);
      #include <colorspace_fragment>
    }`));
  disc.rotation.x = -Math.PI / 2;

  const cone = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.55, 1, 72, 1, true), additive({ uTime: shared.uTime }, PASS, /* glsl */`
    uniform float uTime; varying vec2 vUv;
    void main() {
      float beam = 0.55 + 0.45 * sin(vUv.x * 6.28318 * 22.0 + sin(vUv.x * 6.28318 * 7.0 + uTime * 0.5) * 2.0);
      float alpha = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 2.4) * (0.012 + 0.030 * beam);
      gl_FragColor = vec4(vec3(0.05, 0.50, 1.0) * alpha, 1.0);
      #include <colorspace_fragment>
    }`));

  const count = 260, position = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, r = 0.45 + Math.random() * 0.75;
    position.set([Math.cos(a) * r, Math.random(), Math.sin(a) * r], i * 3);
    seed[i] = Math.random();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const dust = new THREE.Points(geometry, additive({ uTime: shared.uTime }, /* glsl */`
    uniform float uTime; attribute float seed; varying float vLight;
    void main() {
      vec3 p = position;
      p.y = fract(p.y + uTime * (0.012 + seed * 0.02));
      vLight = sin(p.y * 3.14159) * (0.25 + 0.75 * seed);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      gl_PointSize = 1.0 + seed * 2.0;
    }`, /* glsl */`
    varying float vLight;
    void main() {
      gl_FragColor = vec4(vec3(0.25, 0.70, 1.0) * vLight * 0.55, 1.0);
      #include <colorspace_fragment>
    }`));

  group.add(disc, cone, dust);
  group.renderOrder = 1;

  // Ajuste le projecteur aux dimensions du modele.
  group.fit = box => {
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
    const radius = Math.max(size.x, size.z) * 0.62 + size.y * 0.06;
    group.position.set(center.x, box.min.y - size.y * 0.025, center.z);
    disc.scale.set(radius, radius, 1);
    cone.scale.set(radius * 1.02, size.y * 0.55, radius * 1.02);
    cone.position.y = size.y * 0.275;
    dust.scale.set(radius, size.y * 1.1, radius);
  };
  return group;
}

// Fond de la scene holographique : bleu nuit et trame fine.
export function holoBackdrop() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const g = canvas.getContext('2d');
  const fill = g.createRadialGradient(256, 215, 0, 256, 256, 360);
  fill.addColorStop(0, '#071f36');
  fill.addColorStop(0.5, '#031020');
  fill.addColorStop(1, '#01060e');
  g.fillStyle = fill;
  g.fillRect(0, 0, 512, 512);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
