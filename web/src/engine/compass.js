// Repere d'orientation : indique ou sont l'avant, le haut et la droite DU SUJET, quelle que soit la vue.
import * as THREE from 'three';
import { svg } from '../core/dom.js';

// Dans les modeles : +y vers la tete, +z vers l'avant, -x vers la droite du sujet.
const AXES = [
  ['Sup', 0, 1, 0, 'Supérieur (tête)'], ['Inf', 0, -1, 0, 'Inférieur (pieds)'],
  ['Ant', 0, 0, 1, 'Antérieur (avant)'], ['Post', 0, 0, -1, 'Postérieur (dos)'],
  ['D', -1, 0, 0, 'Droite du sujet'], ['G', 1, 0, 0, 'Gauche du sujet'],
];

export function createCompass(host, viewer, onPick) {
  const root = svg('svg', { viewBox: '-50 -50 100 100', role: 'group', 'aria-label': 'Orientation' });
  host.replaceChildren(root);
  const items = AXES.map(([name, x, y, z, title]) => {
    const direction = new THREE.Vector3(x, y, z);
    const group = svg('g', { class: 'axis', tabindex: '0', role: 'button', 'aria-label': title });
    const line = svg('line', { x1: 0, y1: 0 }), disc = svg('circle', { r: 9 }), text = svg('text', { 'text-anchor': 'middle', dy: '2.6' });
    const tip = svg('title', {});
    tip.textContent = `${title} : voir de ce côté`;
    text.textContent = name;
    group.append(tip, line, disc, text);
    const pick = () => onPick(direction.clone().add(new THREE.Vector3(0, 0, y ? 0.001 : 0)));
    group.addEventListener('click', pick);
    group.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    return { group, line, disc, text, direction };
  });
  const turned = new THREE.Vector3(), inverse = new THREE.Quaternion();
  let last = '';

  function update() {
    const q = viewer.camera.quaternion, key = `${q.x.toFixed(3)},${q.y.toFixed(3)},${q.z.toFixed(3)},${q.w.toFixed(3)}`;
    if (key === last) return;
    last = key;
    inverse.copy(q).invert();
    const order = items.map(item => {
      turned.copy(item.direction).applyQuaternion(inverse);
      const x = turned.x * 36, y = -turned.y * 36;
      item.line.setAttribute('x2', x);
      item.line.setAttribute('y2', y);
      item.disc.setAttribute('cx', x);
      item.disc.setAttribute('cy', y);
      item.text.setAttribute('x', x);
      item.text.setAttribute('y', y);
      item.group.style.opacity = (0.42 + 0.58 * (turned.z + 1) / 2).toFixed(2);
      return [turned.z, item.group];
    });
    // Les extremites les plus proches de l'observateur sont dessinees par-dessus.
    for (const [, group] of order.sort((a, b) => a[0] - b[0])) root.append(group);
  }
  viewer.onFrame.push(update);
  update();
}
