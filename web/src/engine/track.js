// Sol qui defile sous le corps : il avance exactement de ce dont le pied d'appui recule.
import * as THREE from 'three';

export function createTrack(viewer, ground) {
  const light = viewer.stage.light, material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uShift: { value: 0 }, uColor: { value: new THREE.Color(light ? '#1f6e66' : '#7fc4e8') }, uShade: { value: light ? 0.16 : 0.5 }, uPower: { value: 1 } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform float uShift; uniform vec3 uColor; uniform float uShade; uniform float uPower; varying vec2 vAt;
      float line(float at, float step_, float width) { float d = abs(fract(at / step_ - 0.5) - 0.5) * step_, w = fwidth(at) * 1.2; return 1.0 - smoothstep(width, width + w, d); }
      void main() {
        float side = smoothstep(0.42, 0.26, abs(vAt.x)), far = smoothstep(1.7, 0.45, abs(vAt.y)), along = vAt.y + uShift;
        float marks = max(line(along, 0.5, 0.0035) * 0.8, line(along, 0.1, 0.0012) * 0.32 * smoothstep(0.30, 0.22, abs(vAt.x)));
        float edge = (1.0 - smoothstep(0.0025, 0.006, abs(abs(vAt.x) - 0.30))) * 0.55;
        float ink = max(marks * step(abs(vAt.x), 0.30), edge) * far * uPower;
        float shade = side * exp(-dot(vAt / vec2(0.17, 0.34), vAt / vec2(0.17, 0.34))) * uShade;
        gl_FragColor = vec4(mix(vec3(0.0), uColor, ink / max(0.001, ink + shade)), clamp(ink + shade, 0.0, 0.92));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3.6), material);
  // Le plan est couche, sa longueur le long de la marche (z).
  mesh.rotation.x = -Math.PI / 2; mesh.rotation.z = Math.PI;
  mesh.position.y = ground - 0.001;
  mesh.renderOrder = -1;
  viewer.scene.add(mesh);
  const floor = viewer.floor;
  floor.visible = false;
  return {
    mesh,
    scroll(dz) { material.uniforms.uShift.value += dz; },
    set power(v) { material.uniforms.uPower.value = v; },
    dispose() { mesh.removeFromParent(); mesh.geometry.dispose(); material.dispose(); viewer.floor.visible = viewer.style === 'classic' && !viewer.noFloor; },
  };
}
