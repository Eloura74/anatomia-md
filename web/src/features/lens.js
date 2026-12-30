// Lentille : un disque qui suit la souris et montre, au meme endroit, les systemes caches dessous.
// La meme scene est dessinee une seconde fois, sans les couches du dessus, dans la seule zone du disque.
import * as THREE from 'three';
import { app, state } from '../core/app.js';
import { $, el } from '../core/dom.js';
import { label } from '../core/text.js';
import { onLeave, leaveModes, setMode } from '../body/modes.js';
import { addCommands } from './commands.js';

// Couches montrees : 1 muscles, 2 os, 3 arteres, 4 veines, 5 nerfs et encephale, 6 organes.
export const SHOWS = {
  muscles: { label: 'Muscles', layers: [1, 2] },
  os: { label: 'Squelette', layers: [2] },
  organes: { label: 'Organes', layers: [3, 4, 5, 6] },
  vaisseaux: { label: 'Vaisseaux', layers: [2, 3, 4] },
  nerfs: { label: 'Encéphale et nerfs', layers: [5] },
  articulations: { label: 'Articulations', layers: [2, 8] },
};
const lens = { on: false, show: 'os', zoom: 1, size: 260, x: 0, y: 0 };
export const lensOn = () => lens.on;

const visible = i => { const part = app.meta.parts[i]; return SHOWS[lens.show].layers.includes(part.layer) && part.src !== 'mh' && !state.hidden.has(i); };

// Remplace un instant ce qui est montre, le temps de dessiner ou de viser.
function under(work) {
  const { viewer } = app, kept = viewer.parts.map(item => item && [item.mesh.visible, item.mesh.material, item.ghost, item.mesh.renderOrder]), floor = viewer.floor.visible, points = viewer.flow?.points.visible;
  viewer.parts.forEach((item, i) => {
    if (!item) return;
    item.mesh.visible = visible(i);
    if (!item.mesh.visible) return;
    item.ghost = false;
    item.mesh.material = viewer.materialFor(i, false);
    item.mesh.renderOrder = 0;
  });
  viewer.floor.visible = false;
  if (viewer.flow) viewer.flow.points.visible = false;
  try { return work(); } finally {
    viewer.parts.forEach((item, i) => { if (item) [item.mesh.visible, item.mesh.material, item.ghost, item.mesh.renderOrder] = kept[i]; });
    viewer.floor.visible = floor;
    if (viewer.flow) viewer.flow.points.visible = points;
  }
}

function paint() {
  const { viewer } = app, { renderer, camera, canvas } = viewer, host = $('lens'), g = host.getContext('2d');
  const rect = canvas.getBoundingClientRect(), ratio = Math.min(viewer.ratio, 2), side = Math.min(Math.round(lens.size * ratio), canvas.width, canvas.height), field = lens.size / lens.zoom;
  if (host.width !== side) host.width = host.height = side;
  Object.assign(host.style, { width: `${lens.size}px`, height: `${lens.size}px`, left: `${lens.x - lens.size / 2}px`, top: `${lens.y - lens.size / 2}px` });
  const { x = 0, y = 0 } = viewer.inset || {}, w = rect.width, h = rect.height;
  under(() => {
    camera.setViewOffset(w, h, x * w / 2 + lens.x - rect.left - field / 2, y * h / 2 + lens.y - rect.top - field / 2, field, field);
    const now = renderer.getPixelRatio();
    renderer.setPixelRatio(1);
    renderer.setViewport(0, 0, side, side);
    renderer.setScissor(0, 0, side, side);
    renderer.setScissorTest(true);
    viewer.lensing = side;
    viewer.render(false);
    viewer.lensing = 0;
    g.clearRect(0, 0, side, side);
    g.drawImage(canvas, 0, canvas.height - side, side, side, 0, 0, side, side);
    renderer.setScissorTest(false);
    renderer.setPixelRatio(now);
    renderer.setViewport(0, 0, w, h);
    viewer.offset();
  });
  const hit = lensPick(lens.x, lens.y), name = $('lens-name');
  name.textContent = hit ? label(app.meta.parts[hit.index]) : SHOWS[lens.show].label;
  Object.assign(name.style, { left: `${lens.x}px`, top: `${Math.min(window.innerHeight - 40, lens.y + lens.size / 2 + 8)}px` });
}

export const lensPick = (x, y) => under(() => app.viewer.pick(x, y));

function move(x, y) { lens.x = x; lens.y = y; app.viewer.invalidate(); }

export function stopLens() {
  if (!lens.on) return;
  lens.on = false;
  app.viewer.loupe = null;
  $('lens').hidden = $('lens-name').hidden = true;
  $('pop-lens').hidden = true;
  $('btn-lens').classList.remove('on');
  $('btn-lens').setAttribute('aria-pressed', 'false');
  document.body.classList.remove('lensing');
  app.viewer.invalidate();
}

export async function startLens(show = lens.show) {
  await setMode('body');
  leaveModes();
  Object.assign(lens, { on: true, show });
  const box = app.viewer.canvas.getBoundingClientRect();
  if (!lens.x) { lens.x = box.left + box.width / 2; lens.y = box.top + box.height * 0.4; }
  app.viewer.setHover(null);
  app.viewer.loupe = paint;
  $('lens').hidden = $('lens-name').hidden = $('pop-lens').hidden = false;
  $('btn-lens').classList.add('on');
  $('btn-lens').setAttribute('aria-pressed', 'true');
  document.body.classList.add('lensing');
  choose(show);
}
export const toggleLens = () => (lens.on ? stopLens() : startLens());

function choose(show) {
  lens.show = show;
  for (const b of $('lens-show').children) { const on = b.dataset.show === show; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
  app.viewer.invalidate();
}

export function bindLens() {
  onLeave(stopLens);
  $('lens-show').append(...Object.entries(SHOWS).map(([id, s]) => { const b = el('button', s.label, { onclick: () => choose(id) }); b.dataset.show = id; return b; }));
  $('btn-lens').onclick = toggleLens;
  $('lens-off').onclick = stopLens;
  $('lens-zoom').oninput = e => { lens.zoom = Number(e.target.value); app.viewer.invalidate(); };
  $('lens-size').oninput = e => { lens.size = Number(e.target.value); app.viewer.invalidate(); };
  app.viewer.canvas.addEventListener('pointermove', e => { if (lens.on && e.pointerType === 'mouse' && !e.buttons) move(e.clientX, e.clientY); });
  // Au doigt : on fait glisser la lentille elle-meme.
  const host = $('lens');
  let grip = null;
  host.addEventListener('pointerdown', e => { grip = [e.clientX - lens.x, e.clientY - lens.y]; host.setPointerCapture(e.pointerId); });
  host.addEventListener('pointermove', e => { if (grip) move(e.clientX - grip[0], e.clientY - grip[1]); });
  for (const end of ['pointerup', 'pointercancel']) host.addEventListener(end, () => { grip = null; });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && lens.on && !document.querySelector('dialog[open]')) stopLens(); });
  addCommands(() => Object.entries(SHOWS).map(([id, s]) => ({ group: 'Outil', title: `Lentille : ${s.label.toLowerCase()}`, keywords: 'loupe voir a travers dessous', run: () => startLens(id) })));
}
