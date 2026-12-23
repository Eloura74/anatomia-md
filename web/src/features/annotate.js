// Dessiner ou pointer par-dessus le modele, pour expliquer en projection. Rien n'est enregistre.
import { $ } from '../core/dom.js';
import { addCommands } from './commands.js';

const FADE = 1100; // duree de vie d'une trace laser, en millisecondes
let strokes = [], stroke = null, laser = false, color = '#ffa23f', frame = 0;

const canvas = () => $('annotate');
export const annotating = () => !canvas().hidden;

function draw() {
  frame = 0;
  const node = canvas(), g = node.getContext('2d'), now = performance.now();
  g.clearRect(0, 0, node.width, node.height);
  g.lineCap = g.lineJoin = 'round';
  strokes = strokes.filter(s => !s.laser || now - s.points.at(-1).t < FADE || s === stroke);
  for (const s of strokes) {
    g.strokeStyle = s.color;
    g.shadowColor = s.color;
    g.shadowBlur = s.laser ? 14 : 3;
    for (let i = 1; i < s.points.length; i++) {
      const a = s.points[i - 1], b = s.points[i];
      g.globalAlpha = s.laser ? Math.max(0, 1 - (now - b.t) / FADE) : 1;
      g.lineWidth = (s.laser ? 6 : 3.5) * devicePixelRatio;
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }
  }
  g.globalAlpha = 1;
  if (strokes.some(s => s.laser)) schedule();
}
const schedule = () => { frame ||= requestAnimationFrame(draw); };
const point = e => ({ x: e.clientX * devicePixelRatio, y: e.clientY * devicePixelRatio, t: performance.now() });

function resize() {
  const node = canvas();
  node.width = window.innerWidth * devicePixelRatio;
  node.height = window.innerHeight * devicePixelRatio;
  schedule();
}

export function setAnnotating(on) {
  canvas().hidden = !on;
  $('annotate-bar').hidden = !on;
  document.body.classList.toggle('annotating', on);
  strokes = [];
  stroke = null;
  if (on) resize();
}

export function bindAnnotate() {
  const node = canvas();
  node.addEventListener('pointerdown', e => {
    node.setPointerCapture(e.pointerId);
    stroke = { color, laser, points: [point(e)] };
    strokes.push(stroke);
  });
  node.addEventListener('pointermove', e => { if (stroke) { stroke.points.push(point(e)); schedule(); } });
  const end = () => { stroke = null; schedule(); };
  node.addEventListener('pointerup', end);
  node.addEventListener('pointercancel', end);
  window.addEventListener('resize', () => { if (annotating()) resize(); });
  for (const b of $('annotate-colors').children) b.onclick = () => {
    color = b.dataset.color;
    for (const other of $('annotate-colors').children) other.classList.toggle('on', other === b);
  };
  $('annotate-laser').onclick = () => { laser = !laser; $('annotate-laser').classList.toggle('on', laser); };
  $('annotate-clear').onclick = () => { strokes = []; schedule(); };
  $('annotate-quit').onclick = () => setAnnotating(false);
  for (const b of document.querySelectorAll('[data-annotate]')) b.onclick = () => setAnnotating(!annotating());
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && annotating()) { e.preventDefault(); setAnnotating(false); } }, true);
  addCommands(() => [{ group: 'Outil', title: 'Dessiner ou pointer sur l’écran', keywords: 'crayon laser annoter', run: () => setAnnotating(true) }]);
}
