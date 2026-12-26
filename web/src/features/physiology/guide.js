// Reperes affiches par-dessus une scene : etiquettes reliees aux structures, et mini-carte de la position dans le corps.
import * as THREE from 'three';
import { $, el } from '../../core/dom.js';

const at = new THREE.Vector3(), smooth = x => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const pool = [];
function slot(i) {
  if (!pool[i]) { const box = el('div', null, { className: 'scene-note' }); box.append(el('i'), el('span')); $('scene-notes').append(box); pool[i] = box; }
  return pool[i];
}
// Etiquettes de l'instant T ; elles apparaissent et s'effacent en douceur.
export function drawNotes(viewer, notes, T) {
  const { width, height, left, top } = viewer.canvas.getBoundingClientRect(), { x = 0, y = 0 } = viewer.inset || {}, right = left + width * (1 - x), low = top + height * (1 - y);
  let used = 0;
  viewer.camera.updateMatrixWorld();
  for (const note of notes || []) {
    const fade = Math.min(smooth((T - note.from) / 0.07), smooth((note.to - T) / 0.07));
    if (fade <= 0.01) continue;
    at.copy(typeof note.at === 'function' ? note.at() : note.at).project(viewer.camera);
    if (at.z > 1 || Math.abs(at.x) > 1 || Math.abs(at.y) > 1) continue;
    const box = slot(used++), px = left + (at.x + 1) / 2 * width, py = top + (1 - at.y) / 2 * height, text = box.lastChild;
    if (text.textContent !== note.text) text.textContent = note.text;
    const w = text.offsetWidth, h = text.offsetHeight, side = px + 44 + w < right - 8 ? 1 : -1, lx = Math.max(left + 8, side > 0 ? px + 40 : px - 40 - w), ly = Math.min(low - h - 8, Math.max(top + 62, py - 46));
    box.style.opacity = fade;
    text.style.transform = `translate(${Math.round(lx)}px, ${Math.round(ly)}px)`;
    const ex = side > 0 ? lx : lx + w, ey = ly + h / 2, length = Math.hypot(ex - px, ey - py);
    box.firstChild.style.transform = `translate(${px}px, ${py}px) rotate(${Math.atan2(ey - py, ex - px)}rad) scaleX(${length})`;
    box.hidden = false;
  }
  for (let i = used; i < pool.length; i++) pool[i].hidden = true;
}
export const clearNotes = () => { for (const box of pool) box.hidden = true; };

// ---- Mini-carte : silhouette de face et de profil, dessinee une fois a partir de la peau du modele.
const VIEWS = [['x', 1], ['z', -1]];
let base = null;
function outline(viewer, parts) {
  const skin = viewer.parts[parts.findIndex(p => p.en === 'skin')];
  if (!skin || base?.skin === skin) return base;
  const { min, max } = skin.box, scale = 128 / (max.y - min.y), canvas = document.createElement('canvas');
  canvas.width = 220; canvas.height = 280;
  const g = canvas.getContext('2d'), p = skin.mesh.geometry.attributes.position, index = skin.mesh.geometry.index.array;
  g.scale(2, 2); g.fillStyle = 'rgba(140,190,220,.34)';
  const place = [37, 90], point = (i, v) => { const axis = VIEWS[v][0], value = axis === 'x' ? p.getX(i) : p.getZ(i), centre = (min[axis] + max[axis]) / 2; return [place[v] + (value - centre) * scale * VIEWS[v][1], 6 + (max.y - p.getY(i)) * scale]; };
  for (let v = 0; v < 2; v++) { g.beginPath(); for (let t = 0; t < index.length; t += 3) { const a = point(index[t], v), b = point(index[t + 1], v), c = point(index[t + 2], v);
    // Une seule face de la peau : l'autre, tracee en sens inverse, effacerait la silhouette.
    if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0) continue;
    g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); } g.globalCompositeOperation = 'source-over'; g.fill('nonzero'); }
  base = { skin, canvas, min, max, scale, place };
  return base;
}
export function drawMap(viewer, parts) {
  const map = outline(viewer, parts), canvas = $('scene-map');
  if (!map) { canvas.hidden = true; return; }
  const g = canvas.getContext('2d'), { min, max, scale, place } = map, { target } = viewer.controls, eye = viewer.camera.position, reach = viewer.camera.position.distanceTo(target) * Math.tan(THREE.MathUtils.degToRad(viewer.camera.fov / 2));
  canvas.hidden = false;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(map.canvas, 0, 0); g.scale(2, 2);
  VIEWS.forEach(([axis, sign], v) => {
    const x = place[v] + (target[axis] - (min[axis] + max[axis]) / 2) * scale * sign, y = 6 + (max.y - target.y) * scale, r = Math.max(3, Math.min(60, reach * scale));
    g.strokeStyle = '#58dcc8'; g.lineWidth = 1.2; g.strokeRect(x - r, y - r, r * 2, r * 2);
    g.fillStyle = '#58dcc8'; g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill();
    // D'ou regarde la camera, vu de dessus la silhouette.
    const dx = (eye[axis] - target[axis]) * sign, dy = -(eye.y - target.y), n = Math.hypot(dx, dy, axis === 'x' ? eye.z - target.z : eye.x - target.x) || 1;
    if (Math.hypot(dx, dy) / n > 0.25) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx / n * 16, y + dy / n * 16); g.stroke(); }
  });
}
