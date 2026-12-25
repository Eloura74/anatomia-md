// Atlas de coupes : la tranche du modele a un niveau donne, dessinee a plat, nommee et cliquable.
// Conventions d'affichage de l'imagerie : le cote droit du sujet est a gauche de l'image.
import { app, state } from '../../core/app.js';
import { $, el } from '../../core/dom.js';
import { label } from '../../core/text.js';
import { conceptOfPart } from '../../body/concepts.js';
import { select, sheetExtensions } from '../../body/selection.js';
import { levelAt } from '../../body/fiche.js';
import { refresh } from '../../body/visibility.js';
import { leaveModes, setMode, inStudio, syncClip } from '../../body/modes.js';
import { female } from '../../body/sex.js';
import { addCommands } from '../commands.js';
import { section, area } from './section.js';
import { closeProbe } from '../probe/panel.js';

// u, v : axes du modele montres a l'horizontale et a la verticale ; flip : sens horizontal.
const PLANES = {
  axial: { axis: 1, u: 0, v: 2, flip: 1, clip: 1, sides: ['A', 'P', 'D', 'G'], look: [0, 0.82, 0.58] },
  coronal: { axis: 2, u: 0, v: 1, flip: 1, clip: 2, sides: ['S', 'I', 'D', 'G'], look: [0, 0, 1] },
  sagittal: { axis: 0, u: 2, v: 1, flip: -1, clip: 3, sides: ['S', 'I', 'A', 'P'], look: [1, 0, 0] },
};
const SKIN = 0;
const STEP = 0.005;

let plane = 'axial', value = null, items = [], frame = 0, later = 0, previousClip = null, quiz = null;
// Loupe : grossissement, et decalage du centre en pixels de l'image.
const view = { zoom: 1, x: 0, y: 0 };
// Question d'examen sur une coupe : niveau impose, aucun nom, pieces mises en evidence choisies par l'examen.
let exam = null;

const panel = () => $('slices');
const open = () => !panel().hidden;

function bounds(axis) {
  let min = Infinity, max = -Infinity;
  for (const p of app.meta.parts) { min = Math.min(min, p.mesh.min[axis]); max = Math.max(max, p.mesh.max[axis]); }
  return [min, max];
}

const centerOf = (els, axis) => {
  let min = Infinity, max = -Infinity;
  for (const i of els) { min = Math.min(min, app.meta.parts[i].mesh.min[axis]); max = Math.max(max, app.meta.parts[i].mesh.max[axis]); }
  return (min + max) / 2;
};

function defaultValue() {
  const { axis } = PLANES[plane];
  if (state.selection.size) return centerOf(state.selection, axis);
  const [min, max] = bounds(axis);
  return min + (max - min) * (plane === 'axial' ? 0.72 : 0.5);
}

// Pieces traversees par le plan, de la plus etendue a la plus petite (dessinee par-dessus).
function compute() {
  const { axis, u, v } = PLANES[plane];
  items = [];
  app.viewer.parts.forEach((item, i) => {
    const { mesh } = app.meta.parts[i];
    if (!item || state.hidden.has(i) || mesh.min[axis] > value || mesh.max[axis] < value) return;
    const geometry = item.mesh.geometry;
    const loops = section(geometry.attributes.position.array, geometry.index.array, axis, value, u, v);
    if (loops.length) items.push({ i, loops, size: loops.reduce((n, l) => n + area(l), 0), color: `#${item.solid.color.getHexString()}` });
  });
  items.sort((a, b) => b.size - a.size);
}

const chosen = i => (exam ? exam.mark.has(i) : quiz?.answered ? quiz.target.els.has(i) : !quiz && state.selection.has(i));

function draw() {
  const canvas = $('slice-canvas'), context = canvas.getContext('2d'), ratio = Math.min(2, window.devicePixelRatio || 1);
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (!width || !height) return;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);

  const { flip, sides } = PLANES[plane];
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
  for (const { loops } of items) for (const loop of loops) for (const [a, b] of loop) {
    left = Math.min(left, a); right = Math.max(right, a); bottom = Math.min(bottom, b); top = Math.max(top, b);
  }
  const scale = view.zoom * Math.min((width - 44) / Math.max(0.04, right - left), (height - 44) / Math.max(0.04, top - bottom));
  const x = a => width / 2 + view.x + flip * (a - (left + right) / 2) * scale;
  const y = b => height / 2 + view.y - (b - (bottom + top) / 2) * scale;
  const style = getComputedStyle(document.documentElement);
  const accent = style.getPropertyValue('--accent').trim(), muted = style.getPropertyValue('--muted').trim();
  const lit = items.some(item => chosen(item.i));

  for (const item of items) {
    item.path = new Path2D();
    let best = null;
    for (const loop of item.loops) {
      loop.forEach(([a, b], k) => (k ? item.path.lineTo(x(a), y(b)) : item.path.moveTo(x(a), y(b))));
      item.path.closePath();
      const size = area(loop);
      if (!best || size > best.size) best = { size, loop };
    }
    item.pixels = item.size * scale * scale;
    item.at = best.loop.reduce((c, [a, b]) => [c[0] + x(a) / best.loop.length, c[1] + y(b) / best.loop.length], [0, 0]);
    const on = chosen(item.i);
    context.globalAlpha = app.meta.parts[item.i].layer === SKIN ? 0.55 : lit && !on ? 0.5 : 1;
    context.fillStyle = on ? accent : item.color;
    context.fill(item.path, 'evenodd');
    context.strokeStyle = on ? '#ffffff' : 'rgba(0,0,0,.55)';
    context.lineWidth = on ? 1.6 : 0.6;
    context.stroke(item.path);
  }
  context.globalAlpha = 1;

  if ($('slice-names').checked && !quiz && !exam) drawNames(context, width, height);

  context.font = '600 12px system-ui, sans-serif';
  context.fillStyle = muted;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  [[width / 2, 11], [width / 2, height - 11], [11, height / 2], [width - 11, height / 2]].forEach(([a, b], k) => {
    context.fillStyle = style.getPropertyValue('--solid').trim();
    context.fillRect(a - 8, b - 8, 16, 16);
    context.fillStyle = muted;
    context.fillText(sides[k], a, b);
  });
  // Echelle.
  const bar = [0.01, 0.02, 0.05, 0.1, 0.2].filter(m => m * scale <= width * 0.3).at(-1) || 0.01;
  context.fillRect(width - 14 - bar * scale, height - 26, bar * scale, 2);
  context.textAlign = 'right';
  context.fillText(`${Math.round(bar * 100)} cm`, width - 14, height - 36);
  canvas.dataset.parts = items.length;
}

function drawNames(context, width, height) {
  const taken = [], seen = new Set();
  context.font = '500 11px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const wanted = items.filter(item => app.meta.parts[item.i].layer !== SKIN).sort((a, b) => chosen(b.i) - chosen(a.i) || b.pixels - a.pixels);
  for (const item of wanted) {
    if (taken.length >= 14) break;
    const text = label(app.meta.parts[item.i]);
    if (seen.has(text) || (item.pixels < 90 && !chosen(item.i))) continue;
    const w = context.measureText(text).width + 10;
    if (item.at[0] < 0 || item.at[0] > width || item.at[1] < 0 || item.at[1] > height) continue;
    const a = Math.min(width - w / 2 - 22, Math.max(w / 2 + 22, item.at[0])), b = Math.min(height - 24, Math.max(24, item.at[1]));
    const box = [a - w / 2, b - 9, a + w / 2, b + 9];
    if (taken.some(t => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue;
    taken.push(box);
    seen.add(text);
    context.fillStyle = 'rgba(8,12,18,.82)';
    context.fillRect(box[0], box[1], w, 18);
    context.fillStyle = '#f2f6fa';
    context.fillText(text, a, b);
  }
}

// Structure sous le curseur : les toutes petites d'abord, par proximite ; sinon celle dessinee au-dessus.
function hit(event) {
  const canvas = $('slice-canvas'), context = canvas.getContext('2d'), box = canvas.getBoundingClientRect();
  const x = (event.clientX - box.left) * canvas.clientWidth / box.width, y = (event.clientY - box.top) * canvas.clientHeight / box.height;
  const ratio = canvas.width / canvas.clientWidth;
  let near = null, distance = 8;
  for (const item of items) {
    const d = Math.hypot(item.at[0] - x, item.at[1] - y);
    if (item.pixels < 160 && d < distance) { near = item; distance = d; }
  }
  if (near) return near;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  for (let k = items.length - 1; k >= 0; k--) if (context.isPointInPath(items[k].path, x * ratio, y * ratio, 'evenodd')) return items[k];
  return null;
}

function caption() {
  const { axis } = PLANES[plane], [min, max] = bounds(axis);
  const level = plane === 'axial' && levelAt(value);
  const height = plane === 'axial' ? `${Math.round((max - value) * 100)} cm sous le sommet du modèle`
    : plane === 'coronal' ? `${Math.round((value - min) * 100)} cm en avant du point le plus postérieur`
      : `${Math.round(Math.abs(value - (min + max) / 2) * 100)} cm ${value < (min + max) / 2 ? 'à droite' : 'à gauche'} du milieu`;
  $('slice-level').textContent = [level && `En regard de ${level}`, height, `${items.length} structures`].filter(Boolean).join(' · ');
}

// La camera regarde la face coupee, autour du niveau choisi.
function frameCut() {
  if (!$('slice-clip').checked) return;
  const { axis, look } = PLANES[plane], key = 'xyz'[axis];
  const box = app.viewer.visibleBox();
  if (box.isEmpty()) return;
  if (plane === 'axial') { box.max.y = Math.min(box.max.y, value + 0.04); box.min.y = Math.max(box.min.y, value - 0.3); }
  else box.max[key] = Math.min(box.max[key], value);
  app.viewer.flyTo(box, app.viewer.camera.position.clone().set(...look));
}

function zoom(factor) {
  const next = Math.min(8, Math.max(1, view.zoom * factor));
  view.x *= next / view.zoom;
  view.y *= next / view.zoom;
  view.zoom = next;
  if (next === 1) view.x = view.y = 0;
  draw();
}

function syncScene() {
  const wanted = $('slice-clip').checked && open();
  if (!wanted) return;
  const { axis, clip } = PLANES[plane];
  const box = app.viewer.visibleBox(), key = 'xyz'[axis];
  if (box.isEmpty()) return;
  state.clip = { axis: clip, position: Math.min(1, Math.max(0, (value - box.min[key]) / (box.max[key] - box.min[key]))), tilt: 0.5, flip: false };
  syncClip();
  refresh();
}

function update(reframe) {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    if (!open()) return;
    compute();
    draw();
    caption();
    syncScene();
    if (reframe) frameCut();
    // Le modele arrive par couches : la tranche est refaite tant qu'il en manque.
    clearTimeout(later);
    if (app.viewer.loading) later = setTimeout(() => update(), 1500);
  });
}

function move(to, reframe) {
  if (exam) return;
  const [min, max] = bounds(PLANES[plane].axis);
  value = Math.min(max - 0.001, Math.max(min + 0.001, to));
  $('slice-pos').value = (value - min) / (max - min);
  stopQuiz();
  update(reframe);
}

function choosePlane(next) {
  plane = next;
  for (const b of $('slice-planes').children) b.classList.toggle('on', b.dataset.plane === plane);
  view.zoom = 1;
  view.x = view.y = 0;
  move(defaultValue(), true);
}

// ---- Exercice : retrouver une structure sur la tranche.
function stopQuiz() {
  quiz = null;
  $('slice-question').textContent = '';
  $('slice-quiz').textContent = 'M’exercer sur cette coupe';
}

function ask() {
  const byName = new Map();
  for (const item of items) {
    if (app.meta.parts[item.i].layer === SKIN || item.pixels < 140) continue;
    const name = label(app.meta.parts[item.i]);
    if (!byName.has(name)) byName.set(name, { name, els: new Set() });
    byName.get(name).els.add(item.i);
  }
  const pool = [...byName.values()].filter(t => t.name !== quiz?.target.name);
  if (pool.length < 2) { stopQuiz(); $('slice-question').textContent = 'Trop peu de structures sur cette coupe : changez de niveau.'; return; }
  quiz = { target: pool[Math.floor(Math.random() * pool.length)], answered: false, right: quiz?.right || 0, total: quiz?.total || 0 };
  $('slice-question').textContent = `Touchez sur la coupe : ${quiz.target.name}`;
  $('slice-quiz').textContent = 'Passer';
  draw();
}

function answer(item) {
  if (quiz.answered || !item) return;
  const right = quiz.target.els.has(item.i);
  quiz.answered = true;
  quiz.total++;
  if (right) quiz.right++;
  const verdict = right ? 'Exact.' : `Vous avez touché : ${label(app.meta.parts[item.i])}. La réponse est en surbrillance.`;
  $('slice-question').textContent = `${verdict} Score : ${quiz.right}/${quiz.total}`;
  $('slice-quiz').textContent = 'Question suivante';
  draw();
}

export async function openSlices() {
  exam = null;
  if (inStudio()) await setMode('body');
  leaveModes();
  if (!open()) previousClip = { ...state.clip };
  panel().hidden = false;
  document.body.classList.add('slicing');
  app.viewer.resize();
  for (const b of $('slice-planes').children) b.classList.toggle('on', b.dataset.plane === plane);
  move(value === null || state.selection.size ? defaultValue() : value, true);
}

function showPanel() {
  panel().hidden = false;
  document.body.classList.add('slicing');
  app.viewer.resize();
  for (const b of $('slice-planes').children) b.classList.toggle('on', b.dataset.plane === plane);
}

export function examSlice(at) {
  if (!exam) previousClip = null;
  plane = at.plane;
  value = at.level;
  exam = { mark: new Set(), onPick: at.onPick };
  view.zoom = 1;
  view.x = view.y = 0;
  stopQuiz();
  $('slice-hover').textContent = '';
  showPanel();
  const [min, max] = bounds(PLANES[plane].axis);
  $('slice-pos').value = (value - min) / (max - min);
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(redraw);
}
// Refaite tant que le modele n'est pas complet.
function redraw() {
  if (!exam || !open()) return;
  compute();
  draw();
  caption();
  clearTimeout(later);
  if (app.viewer.loading) later = setTimeout(redraw, 1500);
}
export function markSlice(els) {
  if (!exam) return;
  exam.mark = new Set(els);
  if (items.length) draw();
}
export function endExamSlice() {
  if (!exam) return;
  exam = null;
  panel().hidden = true;
  document.body.classList.remove('slicing');
  app.viewer.resize();
}

// Position a l'ecran d'une piece de la tranche (essais automatises).
export function slicePoint(index) {
  const item = items.find(it => it.i === index), box = $('slice-canvas').getBoundingClientRect();
  return item?.at ? [box.left + item.at[0], box.top + item.at[1]] : null;
}

// Coupe affichee, pour qu'un examen puisse la reprendre.
export const sliceState = () => (open() && !exam ? { plane, level: value, parts: items.map(item => item.i) } : null);
export async function showSlice(at) {
  await openSlices();
  choosePlane(at.plane);
  move(at.level, true);
}

// keepCamera : une autre activite cadre deja la vue.
export function closeSlices(keepCamera) {
  if (!open() || exam) return;
  panel().hidden = true;
  document.body.classList.remove('slicing');
  stopQuiz();
  app.viewer.resize();
  if (previousClip && $('slice-clip').checked) { state.clip = previousClip; syncClip(); refresh(); if (keepCamera !== true) app.viewer.flyTo(app.viewer.visibleBox()); }
}

export function bindSlices() {
  $('btn-slices').onclick = () => (open() ? closeSlices() : openSlices());
  $('open-slices').onclick = openSlices;
  $('slices-close').onclick = closeSlices;
  $('btn-reset').addEventListener('click', () => { previousClip = null; closeSlices(); });
  $('mode-studio').addEventListener('click', closeSlices);
  for (const b of $('slice-planes').children) b.onclick = () => choosePlane(b.dataset.plane);
  $('slice-pos').oninput = e => {
    const [min, max] = bounds(PLANES[plane].axis);
    move(min + Number(e.target.value) * (max - min));
  };
  $('slice-up').onclick = () => move(value + STEP);
  $('slice-down').onclick = () => move(value - STEP);
  $('slice-names').onchange = draw;
  $('slice-clip').onchange = () => {
    if ($('slice-clip').checked) return syncScene();
    state.clip.axis = 0; syncClip(); refresh();
  };
  $('slice-here').onclick = () => { if (state.selection.size) move(centerOf(state.selection, PLANES[plane].axis)); };
  $('slice-quiz').onclick = () => { if (quiz && !quiz.answered) quiz.total++; ask(); };

  const canvas = $('slice-canvas');
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    if (e.ctrlKey || e.shiftKey) zoom(Math.sign(e.deltaY || e.deltaX) > 0 ? 1 / 1.2 : 1.2);
    else move(value - Math.sign(e.deltaY) * STEP);
  }, { passive: false });
  canvas.addEventListener('keydown', e => {
    const way = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
    if (way) { e.preventDefault(); e.stopPropagation(); move(value + way * STEP); }
  });
  $('slice-zoom-in').onclick = () => zoom(1.5);
  $('slice-zoom-out').onclick = () => zoom(1 / 1.5);
  // Image agrandie : on la deplace en la faisant glisser ; un glissement n'est pas un clic.
  let drag = null, dragged = false;
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; dragged = false; });
  window.addEventListener('pointerup', () => { drag = null; });
  canvas.addEventListener('pointermove', e => {
    if (!drag || view.zoom === 1) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!dragged && Math.hypot(dx, dy) < 5) return;
    dragged = true;
    view.x += dx;
    view.y += dy;
    drag = { x: e.clientX, y: e.clientY };
    draw();
  });
  canvas.addEventListener('click', e => {
    if (dragged) return;
    const item = hit(e);
    if (exam) return void (item && exam.onPick?.(item.i));
    if (quiz) return answer(item);
    if (item) { state.reveal = false; select([item.i], conceptOfPart(item.i)); }
  });
  canvas.addEventListener('pointermove', e => {
    const item = !quiz && !exam && e.pointerType === 'mouse' && hit(e);
    $('slice-hover').textContent = item ? label(app.meta.parts[item.i]) : '';
  });
  canvas.addEventListener('pointerleave', () => { $('slice-hover').textContent = ''; });
  new ResizeObserver(() => { if (open()) draw(); }).observe(canvas);
  sheetExtensions.push(concept => {
    $('slice-here').disabled = !concept;
    if (open() && !exam) requestAnimationFrame(draw);
  });
  if (female) $('slice-note').textContent += ' Corps féminin composite : la plupart des muscles manquent.';
  // Une visite, une animation ou un exercice reprennent la vue entiere : la tranche et la sonde se retirent.
  const yieldView = () => {
    if (!$('tour').hidden || !$('physio').hidden || document.body.classList.contains('quizzing')) { closeSlices(true); closeProbe(); }
  };
  const watch = new MutationObserver(yieldView);
  for (const node of [$('tour'), $('physio')]) watch.observe(node, { attributeFilter: ['hidden'] });
  watch.observe(document.body, { attributeFilter: ['class'] });
  addCommands(() => [{ group: 'Outil', title: 'Atlas de coupes', keywords: 'tranche scanner irm axiale coronale sagittale', run: openSlices }]);
}
