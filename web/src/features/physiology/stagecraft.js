// Accessoires dessines des mouvements du corps entier : escalier qui defile, ballon, rubans qui suivent la cheville et le poignet.
import * as THREE from 'three';
import { STEP } from './gait-rules.js';

const free = object => { object.removeFromParent(); object.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); };

// Marches sous l'avant du pied : elles descendent exactement comme le pied d'appui.
export function createStairs(viewer, ref, landing) {
  const group = new THREE.Group(), light = viewer.stage.light && viewer.style !== 'lumiere', { rise, depth } = STEP, steps = [];
  const box = new THREE.BoxGeometry(0.62, rise, depth), edges = new THREE.EdgesGeometry(box);
  for (let k = -2; k < 5; k++) {
    const face = new THREE.MeshBasicMaterial({ color: light ? '#cfe3e2' : '#0d2238', transparent: true, opacity: 0.5, depthWrite: false }), wire = new THREE.LineBasicMaterial({ color: light ? '#1f6e66' : '#7fc4e8', transparent: true });
    const step = new THREE.Group(); step.add(new THREE.Mesh(box, face), new THREE.LineSegments(edges, wire));
    step.userData = { k, face, wire }; group.add(step); steps.push(step);
  }
  viewer.scene.add(group);
  return {
    // Une demi-foulee fait defiler une marche.
    update(t) {
      const slide = (t * 2) % 1;
      for (const step of steps) {
        const { k, face, wire } = step.userData, at = k - slide, shown = Math.max(0, Math.min(1, (at + 2.6) / 0.9)) * Math.max(0, Math.min(1, (3.9 - at) / 1.1));
        step.position.set(0, landing[0] + at * rise - rise / 2, landing[1] + at * depth);
        face.opacity = 0.5 * shown; wire.opacity = 0.9 * shown;
      }
    },
    dispose: () => free(group),
  };
}

// Ballon : au pied jusqu'au contact, puis une parabole ralentie.
export function createBall(viewer, start, contact) {
  const radius = 0.11, group = new THREE.Group(), glow = viewer.style === 'lumiere', skin = glow ? new THREE.MeshBasicMaterial({ color: '#14324e', transparent: true, opacity: 0.75 }) : new THREE.MeshStandardMaterial({ color: '#f2f5f7', roughness: 0.5 }), seams = new THREE.MeshBasicMaterial({ color: glow ? '#8fc6ea' : '#17304a' });
  group.add(new THREE.Mesh(new THREE.SphereGeometry(radius, 40, 28), skin), ...[[0, 0], [Math.PI / 2, 0], [0, Math.PI / 2]].map(([x, y]) => { const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.0028, 8, 64), seams); ring.rotation.set(x, y, 0); return ring; }));
  viewer.scene.add(group);
  return {
    update(t) {
      const u = Math.max(0, t - contact) / (1 - contact);
      group.position.set(start.x, start.y + 1.5 * u - 1.1 * u * u, start.z + 3.4 * u);
      group.rotation.x = u * 9;
      group.visible = u < 0.98;
    },
    dispose: () => free(group),
  };
}

// Ruban de lumiere : le trajet recent d'un point du corps. Il recule avec le sol.
const COUNT = 44;
export function createRibbon(viewer, color, width = 0.012) {
  const positions = new Float32Array(COUNT * 2 * 3), fades = new Float32Array(COUNT * 2), index = [];
  for (let i = 0; i < COUNT; i++) { fades[i * 2] = fades[i * 2 + 1] = i / (COUNT - 1); if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3)); geometry.setAttribute('fade', new THREE.BufferAttribute(fades, 1)); geometry.setIndex(index);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: viewer.stage.light && viewer.style !== 'lumiere' ? THREE.NormalBlending : THREE.AdditiveBlending, uniforms: { uColor: { value: new THREE.Color(color) } },
    vertexShader: 'attribute float fade; varying float vFade; void main() { vFade = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uColor; varying float vFade; void main() {\ngl_FragColor = vec4(uColor, vFade * vFade * 0.75);\n#include <colorspace_fragment>\n}',
  });
  const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; mesh.renderOrder = 11;
  viewer.scene.add(mesh);
  const trail = [], way = new THREE.Vector3(), toEye = new THREE.Vector3();
  return {
    clear() { trail.length = 0; mesh.visible = false; },
    push(point, back) {
      for (const p of trail) { p.y += back[0]; p.z += back[1]; }
      trail.push(point.clone()); if (trail.length > COUNT) trail.shift();
      mesh.visible = trail.length > 2;
      if (!mesh.visible) return;
      const eye = viewer.camera.position;
      for (let i = 0; i < COUNT; i++) {
        const j = Math.max(0, trail.length - COUNT + i), p = trail[j], q = trail[Math.min(trail.length - 1, j + 1)], o = trail[Math.max(0, j - 1)];
        way.copy(q).sub(o).cross(toEye.copy(eye).sub(p)).normalize().multiplyScalar(width * (i / COUNT) * 0.5);
        positions.set([p.x + way.x, p.y + way.y, p.z + way.z, p.x - way.x, p.y - way.y, p.z - way.z], i * 6);
      }
      geometry.attributes.position.needsUpdate = true;
    },
    dispose: () => free(mesh),
  };
}
