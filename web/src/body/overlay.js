// Etiquettes et mesure dessinees par-dessus la vue 3D.
import * as THREE from 'three';
import { app, state } from '../core/app.js';
import { $, el, svg, isSmall } from '../core/dom.js';
import { label } from '../core/text.js';
import { toast } from '../core/toast.js';
import { drawLabels } from '../engine/labels.js';
import { quiz } from '../features/quiz.js';

export function setMeasure(on) {
  state.measure = on ? { points: [] } : null;
  $('btn-measure').classList.toggle('on', on);
  document.body.classList.toggle('picking', on);
  if (on) toast('Cliquez deux points sur le modèle.');
  draw();
}
export function addMeasurePoint(point) {
  if (state.measure.points.length >= 2) state.measure.points = [];
  state.measure.points.push(point);
  draw();
}

let items = [], timer = 0;
export function scheduleLabels() {
  clearTimeout(timer);
  timer = setTimeout(() => { compute(); draw(); }, 90);
}

// Les plus grandes pieces dont le centre est le plus proche de la camera, une par nom.
function compute() {
  items = [];
  const { viewer, meta } = app;
  if (!state.labels || quiz.active) return;
  const seen = new Set();
  const candidates = viewer.parts.filter(p => p && p.mesh.visible && !p.ghost)
    .map(p => ({ p, size: p.box.getSize(new THREE.Vector3()).lengthSq() / Math.max(0.2, viewer.camera.position.distanceTo(p.center)) }))
    .sort((a, b) => b.size - a.size);
  for (const { p } of candidates) {
    if (items.length >= (isSmall() ? 10 : 28)) break;
    const point = p.center.clone().add(p.offset);
    if (viewer.plane.distanceToPoint(point) < 0) continue;
    const name = label(meta.parts[p.index]);
    if (seen.has(name)) continue;
    seen.add(name);
    items.push({ name, point });
  }
}

export function draw() {
  const lines = $('lines'), labels = $('labels');
  drawLabels({
    viewer: app.viewer, items, lines, box: labels,
    low: isSmall() ? 6 : $('systems').getBoundingClientRect().right + 12,
    high: isSmall() ? window.innerWidth - 6 : $('views').getBoundingClientRect().left - 12,
    top: 74, bottom: window.innerHeight - 100, gap: 50,
  });
  if (state.measure?.points.length) {
    const at = state.measure.points.map(p => app.viewer.project(p));
    for (const a of at) lines.append(svg('circle', { cx: a.x, cy: a.y, r: 4 }));
    if (at.length === 2) {
      lines.append(svg('line', { x1: at[0].x, y1: at[0].y, x2: at[1].x, y2: at[1].y, class: 'measure' }));
      const cm = state.measure.points[0].distanceTo(state.measure.points[1]) * 100;
      const value = el('span', `${cm.toFixed(1).replace('.', ',')} cm · modèle générique`, { className: 'value' });
      value.style.left = `${(at[0].x + at[1].x) / 2}px`;
      value.style.top = `${(at[0].y + at[1].y) / 2}px`;
      labels.append(value);
    }
  }
}

export function bindOverlay() {
  const { viewer } = app;
  viewer.controls.addEventListener('change', () => {
    $('labels').style.opacity = 0.25;
    clearTimeout(timer);
    draw();
    timer = setTimeout(() => { $('labels').style.opacity = 1; compute(); draw(); }, 180);
  });
  let exploding = false;
  viewer.onFrame.push(() => {
    const moving = viewer.parts.some(p => p && p.offset.distanceToSquared(p.goal) > 1e-8);
    if (exploding && !moving) scheduleLabels();
    exploding = moving;
  });
  $('btn-measure').onclick = () => {
    if (state.explode) return toast('Mesure impossible en vue éclatée.');
    const on = !state.measure;
    measureLeave();
    setMeasure(on);
  };
  $('btn-labels').onclick = () => { state.labels = !state.labels; $('btn-labels').classList.toggle('on', state.labels); compute(); draw(); };
}
// Fourni par main.js pour eviter que ce module ne depende des modes.
let measureLeave = () => {};
export const beforeMeasure = hook => { measureLeave = hook; };
