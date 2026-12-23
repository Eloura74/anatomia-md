// Etat de l'atlas et interface.
import * as THREE from 'three';
import { Viewer } from './viewer.js';
import { spread } from './layout.js';
import { createStudio } from './studio.js';
import { createPrefs } from './prefs.js';
import { createQuiz } from './quiz.js';
import { decodeCamera, encodeCamera, readView, showShare } from './share.js';
import { createAccount } from './account.js';

/* global BUILD */
const VERSION = typeof BUILD === 'undefined' ? '' : `?v=${BUILD}`;

const $ = id => document.getElementById(id);
const LAYERS = [
  { id: 0, name: 'Peau', color: '#c99a83' }, { id: 1, name: 'Muscles', color: '#c2483d' },
  { id: 2, name: 'Squelette', color: '#d9ccae' }, { id: 3, name: 'Artères', color: '#e0433b' },
  { id: 4, name: 'Veines', color: '#5a7ddb' }, { id: 5, name: 'Nerfs et encéphale', color: '#e0bd4a' },
  { id: 6, name: 'Organes', color: '#cf8a70' }, { id: 7, name: 'Non classé', color: '#8c7468' },
];
// Etats par couche : 0 visible, 1 translucide, 2 masque.
const PRESETS = [
  { name: 'Écorché', layers: [2, 0, 0, 0, 0, 0, 0, 0] },
  { name: 'Squelette', layers: [2, 2, 0, 2, 2, 2, 2, 2] },
  { name: 'Organes', layers: [2, 2, 1, 2, 2, 2, 0, 2] },
  { name: 'Vaisseaux', layers: [2, 2, 1, 0, 0, 2, 2, 2] },
  { name: 'Nerveux', layers: [2, 2, 1, 2, 2, 0, 2, 2] },
  { name: 'Radiographie', layers: [1, 2, 0, 1, 1, 2, 1, 2] },
  { name: 'Silhouette', layers: [0, 0, 0, 0, 0, 0, 0, 0] },
];
const VIEWS = { front: [0, 0, 1], back: [0, 0, -1], right: [-1, 0, 0], left: [1, 0, 0], top: [0, 1, 0.001] };

const fold = s => s.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const label = c => cap(c.fr || c.en);

let meta, viewer, studio = null, concepts = [], conceptByName = new Map(), prefs, account, catalog = null;
const quiz = createQuiz();
const state = {
  layers: PRESETS[0].layers.slice(), hidden: new Set(), isolated: null, selection: new Set(), concept: null,
  context: false, reveal: false, explode: 0, clip: { axis: 0, position: 0.5, tilt: 0.5, flip: false },
  labels: false, measure: null, tour: null, history: [],
};

// ---------------- Donnees
function decodeBase64(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
// La version hors ligne embarque les donnees dans la page ; la version web les charge a cote.
const embedded = name => document.getElementById('data-' + name);
async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw Object.assign(new Error(`${url} : ${response.status}`), { status: response.status });
  return response;
}
async function readJson(name) {
  const inline = embedded(name);
  return inline ? JSON.parse(inline.textContent) : (await download(`data/${name}.json${VERSION}`)).json();
}
async function readBinary(name, url = `data/${name}.bin${VERSION}`) {
  const inline = embedded(name);
  if (inline) return decodeBase64(JSON.parse(inline.textContent).b64);
  return new Uint8Array(await (await download(url)).arrayBuffer());
}

function buildConcepts() {
  const seen = new Map();
  for (const g of meta.groups) seen.set(g.en, { ...g, els: g.els.slice() });
  meta.parts.forEach((p, i) => { if (!seen.has(p.en)) seen.set(p.en, { id: p.id, en: p.en, fr: p.fr, els: [i] }); });
  concepts = [...seen.values()].filter(c => c.els.length).sort((a, b) => a.els.length - b.els.length);
  for (const c of concepts) {
    c.search = [fold(c.fr || ''), fold(c.en)];
    c.set = new Set(c.els);
    conceptByName.set(c.en, c);
  }
}

// ---------------- Visibilite
const isShown = i => state.layers[meta.parts[i].layer] !== 2 && !state.hidden.has(i) && (!state.isolated || state.isolated.has(i));

function refresh() {
  if (state.tour) {
    const { path, current } = state.tour;
    viewer.apply(i => ({ shown: path.has(i), ghost: !current.has(i), selected: current.has(i) }));
  } else {
    viewer.apply(i => {
      const ghost = state.layers[meta.parts[i].layer] === 1
        || ((state.context || state.reveal) && state.selection.size > 0 && !state.selection.has(i));
      return { shown: isShown(i) && !(state.explode && ghost), ghost, selected: state.selection.has(i) && !state.isolatedQuiet };
    });
  }
  layout();
  viewer.setClip(state.clip.axis, state.clip.position, state.clip.flip, state.clip.tilt);
  renderLayers();
  $('act-context').classList.toggle('on', state.context || state.reveal);
  $('btn-undo').disabled = state.history.length === 0;
  scheduleLabels();
}

function remember() {
  state.history.push({ layers: state.layers.slice(), hidden: new Set(state.hidden), isolated: state.isolated && new Set(state.isolated) });
  if (state.history.length > 60) state.history.shift();
}
function undo() {
  const last = state.history.pop();
  if (!last) return;
  Object.assign(state, last);
  refresh();
}

// Vue eclatee : une colonne par systeme pour le corps entier, sinon chaque piece s'ecarte des autres.
function layout() {
  const shown = [];
  viewer.parts.forEach(item => { if (item) { item.goal.set(0, 0, 0); if (item.mesh.visible) shown.push(item); } });
  if (!state.explode || !shown.length) return;
  const used = [...new Set(shown.map(s => meta.parts[s.index].layer))].sort((a, b) => a - b);
  if (used.length > 1 && shown.length > 150) {
    for (const s of shown) s.goal.x = (used.indexOf(meta.parts[s.index].layer) - (used.length - 1) / 2) * 0.78 * state.explode;
  } else spread(shown, state.explode);
}

function frameSelection(direction) {
  const only = state.tour ? state.tour.current : state.selection;
  const box = only.size ? viewer.visibleBox(i => only.has(i)) : viewer.visibleBox();
  if (box.isEmpty()) return viewer.flyTo(viewer.visibleBox(), direction);
  // En transparence, reculer pour garder des reperes autour de la structure.
  if (only.size && !state.tour && (state.context || state.reveal)) {
    box.expandByScalar(Math.max(0.05, box.getSize(new THREE.Vector3()).length() * 0.3));
  }
  viewer.flyTo(box, direction);
}

// ---------------- Selection et fiche
function cardFor(concept) {
  const keys = c => [c.en, c.en.replace(/\b(left|right)\b/, '*')];
  for (const k of keys(concept)) if (meta.cards[k]) return { text: meta.cards[k], of: null };
  // Sinon, la fiche du plus petit ensemble qui contient la structure.
  for (const parent of concepts) {
    if (parent.els.length <= concept.els.length || parent.els.length > 60) continue;
    if (!concept.els.every(i => parent.set.has(i))) continue;
    for (const k of keys(parent)) if (meta.cards[k]) return { text: meta.cards[k], of: parent };
  }
  return null;
}

function el(tag, text, attributes = {}) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  Object.assign(node, attributes);
  return node;
}
const chip = c => el('button', label(c), { onclick: () => choose(c) });

function showSheet(concept) {
  state.concept = concept;
  $('welcome').hidden = !!concept;
  $('sheet').hidden = !concept;
  $('info').classList.toggle('open', !!concept);
  if (!concept) return;
  $('name').textContent = label(concept);
  $('latin').textContent = concept.fr ? concept.en : 'nom français non disponible';
  const card = $('card');
  card.replaceChildren();
  const found = cardFor(concept);
  if (found) {
    if (found.of) card.append(el('p', `Fiche de l'ensemble : ${label(found.of)}`, { className: 'meta' }));
    const list = el('ul'), source = el('p', null, { className: 'source' });
    for (const line of found.text.split('\n')) {
      if (line.startsWith('•')) list.append(el('li', line.slice(1).trim()));
      else if (line.startsWith('http')) source.append(' · ', el('a', 'voir la page', { href: line, target: '_blank', rel: 'noopener' }));
      else if (line.startsWith('Source')) source.append(line);
    }
    card.append(list, source, el('p', 'Fiche non relue par un professionnel de santé.', { className: 'meta' }));
  } else {
    card.append(el('p', 'Pas encore de fiche pour cette structure.'));
  }
  const parents = concepts.filter(c => c.els.length > concept.els.length && concept.els.every(i => c.set.has(i))).slice(0, 6);
  $('parents').replaceChildren(...parents.map(chip));
  $('parents-block').hidden = !parents.length;
  const children = concept.els.length > 1
    ? concepts.filter(c => c.els.length < concept.els.length && c.els.every(i => concept.set.has(i))).reverse().slice(0, 30) : [];
  $('children').replaceChildren(...children.map(chip));
  $('children-block').hidden = !children.length;
  $('act-studio').hidden = !studioOf(concept);
  $('ids').textContent = `${concept.id} · ${concept.els.length} pièce${concept.els.length > 1 ? 's' : ''} · BodyParts3D 3.0`;
  $('info').scrollTop = 0;
}

function select(indices, concept) {
  state.selection = new Set(indices);
  state.isolatedQuiet = false;
  showSheet(concept);
  refresh();
}

// Choix par le nom : revele ce qui etait masque puis cadre la structure.
function choose(concept) {
  leaveModes();
  remember();
  for (const i of concept.els) {
    state.hidden.delete(i);
    if (state.layers[meta.parts[i].layer] === 2) state.layers[meta.parts[i].layer] = 0;
  }
  if (state.isolated && !concept.els.every(i => state.isolated.has(i))) state.isolated = null;
  // Une structure cherchee par son nom peut etre interne : le reste devient translucide.
  state.reveal = true;
  select(concept.els, concept);
  frameSelection();
}

const conceptOfPart = i => conceptByName.get(meta.parts[i].en) || { id: meta.parts[i].id, en: meta.parts[i].en, fr: meta.parts[i].fr, els: [i], set: new Set([i]) };

function isolate() {
  if (!state.selection.size) return;
  remember();
  state.isolated = new Set(state.selection);
  for (const i of state.selection) {
    state.hidden.delete(i);
    if (state.layers[meta.parts[i].layer] !== 0) state.layers[meta.parts[i].layer] = 0;
  }
  state.context = false;
  state.reveal = false;
  state.isolatedQuiet = true;
  refresh();
  frameSelection();
}
function hideSelection() {
  if (!state.selection.size) return;
  remember();
  for (const i of state.selection) state.hidden.add(i);
  select([], null);
}
function reset() {
  leaveModes();
  Object.assign(state, {
    layers: PRESETS[0].layers.slice(), hidden: new Set(), isolated: null, context: false, reveal: false, explode: 0, history: [],
    clip: { axis: 0, position: 0.5, tilt: 0.5, flip: false },
  });
  $('explode').value = 0;
  syncClip();
  select([], null);
  $('q').value = '';
  viewer.flyTo(viewer.visibleBox(), new THREE.Vector3(0, 0, 1));
}

// ---------------- Couches et vues
function renderLayers() {
  const counts = new Array(8).fill(0);
  for (const p of meta.parts) counts[p.layer]++;
  $('layers').replaceChildren(...LAYERS.filter(l => counts[l.id]).map(l => {
    const mode = state.layers[l.id];
    const button = el('button', null, {
      title: 'Cliquer : visible, translucide, masqué',
      onclick: () => { leaveModes(); remember(); state.layers[l.id] = (mode + 1) % 3; state.isolated = null; refresh(); },
    });
    button.setAttribute('aria-label', `${l.name} : ${['visible', 'translucide', 'masqué'][mode]}`);
    const dot = el('i', null, { className: 'dot' });
    dot.style.setProperty('--c', l.color);
    button.append(dot, el('span', l.name), el('small', String(counts[l.id])));
    const item = el('li', null, { className: ['', 'glass', 'off'][mode] });
    item.append(button);
    return item;
  }));
  for (const [n, button] of [...$('presets').children].entries()) {
    button.classList.toggle('on', !state.isolated && PRESETS[n].layers.every((v, i) => v === state.layers[i]));
  }
}

function preset(p) {
  leaveModes();
  remember();
  Object.assign(state, { layers: p.layers.slice(), isolated: null, hidden: new Set(), context: false, reveal: false });
  select([], null);
  $('q').value = '';
  viewer.flyTo(viewer.visibleBox());
}

// ---------------- Recherche
let ranked = [], cursor = 0;
function search(query) {
  const q = fold(query.trim());
  ranked = [];
  if (q) {
    for (const c of concepts) {
      let score = 0;
      for (const n of c.search) {
        if (!n) continue;
        const s = n === q ? 5 : n.startsWith(q) ? 4 : (' ' + n).includes(' ' + q) ? 3 : n.includes(q) ? 2
          : q.split(' ').every(w => n.includes(w)) ? 1 : 0;
        score = Math.max(score, s);
      }
      if (score) ranked.push([score, c]);
    }
    ranked.sort((a, b) => b[0] - a[0] || label(a[1]).length - label(b[1]).length);
  }
  ranked = ranked.slice(0, 40).map(r => r[1]);
  cursor = 0;
  renderResults(q);
}
function renderResults(q) {
  const list = $('results');
  list.hidden = !q;
  list.replaceChildren(...ranked.map((c, n) => {
    const item = el('li', null, { onmousedown: e => { e.preventDefault(); pickResult(n); } });
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', n === cursor);
    item.append(el('span', label(c)), el('small', c.fr ? c.en : ''));
    return item;
  }));
  if (q && !ranked.length) list.append(el('li', 'Aucune structure de ce nom dans ce modèle.'));
  list.children[cursor]?.scrollIntoView({ block: 'nearest' });
}
function pickResult(n) {
  const concept = ranked[n];
  if (!concept) return;
  $('results').hidden = true;
  $('q').value = label(concept);
  $('q').blur();
  choose(concept);
}

// ---------------- Visites guidees
function startTour(tour) {
  leaveModes();
  const steps = tour.steps.map(s => ({ ...s, els: s.names.flatMap(n => conceptByName.get(n)?.els || []) }));
  const path = new Set(steps.flatMap(s => s.els));
  if (!path.size) return toast('Cette visite ne peut pas être affichée avec ce modèle.');
  state.tour = { ...tour, steps, path, step: 0, current: new Set(), playing: false, clock: 0 };
  state.explode = 0;
  $('explode').value = 0;
  state.clip.axis = 0;
  syncClip();
  showSheet(null);
  $('tour').hidden = false;
  showStep(0);
}
function showStep(n) {
  const tour = state.tour;
  if (!tour) return;
  tour.step = Math.max(0, Math.min(tour.steps.length - 1, n));
  const step = tour.steps[tour.step];
  tour.current = new Set(step.els);
  tour.clock = performance.now();
  $('tour-title').textContent = `${tour.title} · étape ${tour.step + 1} sur ${tour.steps.length}`;
  $('tour-text').textContent = step.text;
  $('tour-source').textContent = (step.note ? step.note + ' · ' : '') + tour.source + ' · non relue';
  $('tour-bar').style.width = `${(tour.step + 1) / tour.steps.length * 100}%`;
  $('tour-prev').disabled = tour.step === 0;
  $('tour-next').disabled = tour.step === tour.steps.length - 1;
  if (tour.step === tour.steps.length - 1) tour.playing = false;
  $('tour-play').classList.toggle('on', tour.playing);
  refresh();
  if (tour.current.size) {
    const box = viewer.visibleBox(i => tour.current.has(i));
    box.expandByScalar(0.07);
    viewer.flyTo(box);
  }
}

// ---------------- Exercices
function quizPool(kind) {
  const size = new THREE.Vector3();
  const big = c => c.els.some(i => viewer.parts[i] && viewer.parts[i].box.getSize(size).length() > 0.035);
  const pool = concepts.filter(c => c.fr && c.els.length <= 4 && c.els.every(isShown)
    && state.layers[meta.parts[c.els[0]].layer] === 0 && big(c));
  const item = c => ({ name: label(c), ids: c.set, group: meta.parts[c.els[0]].layer, concept: c });
  if (kind === 'name') return pool.map(item);
  // Localiser : seulement des structures qu'un clic peut atteindre.
  const out = [], names = new Set(), order = pool.map((c, i) => [Math.random(), i]).sort((a, b) => a[0] - b[0]);
  const stop = performance.now() + 1500;
  for (const [, i] of order) {
    if (out.length >= 24 || performance.now() > stop) break;
    const c = pool[i];
    if (!names.has(label(c)) && c.els.some(e => viewer.exposed(e))) { names.add(label(c)); out.push(item(c)); }
  }
  return out;
}

function highlight(ids, context) {
  state.selection = new Set(ids);
  state.context = context;
  state.reveal = false;
  refresh();
}
function flyAround(ids, margin = 0.12) {
  const box = viewer.visibleBox(i => ids.has(i));
  box.expandByScalar(Math.max(margin, box.getSize(new THREE.Vector3()).length() * 0.45));
  viewer.flyTo(box);
}

const bodyQuiz = {
  pool: quizPool,
  ask(target, kind) {
    if (kind === 'name') { highlight(target.ids, true); flyAround(target.ids, 0.16); }
    else highlight([], false);
  },
  reveal(target, right) {
    if (!quiz.finding) return;
    highlight(target.ids, !right);
    if (!right) flyAround(target.ids);
  },
  clear() { highlight([], false); },
  review(target) { choose(target.concept); },
};

function startQuiz(kind = 'find') {
  if (viewer.loading) return toast('Encore un instant : le modèle finit de charger.');
  leaveModes();
  state.explode = 0;
  state.clip.axis = 0;
  state.isolatedQuiet = false;
  $('explode').value = 0;
  syncClip();
  showSheet(null);
  refresh();
  viewer.flyTo(viewer.visibleBox());
  if (!quiz.start(bodyQuiz, kind)) toast('Affichez au moins un système (plein) pour commencer.');
}

function closePopovers() {
  for (const id of ['pop-clip', 'pop-explode']) $(id).hidden = true;
  $('btn-explode').classList.toggle('on', state.explode > 0);
  $('btn-clip').classList.toggle('on', !!state.clip.axis);
}

function leaveModes() {
  quiz.stop();
  closePopovers();
  if (state.tour) { state.tour = null; $('tour').hidden = true; state.selection = new Set(); refresh(); }
  if (state.measure) setMeasure(false);
}

// ---------------- Mesure, etiquettes et reperes dessines
function setMeasure(on) {
  state.measure = on ? { points: [] } : null;
  $('btn-measure').classList.toggle('on', on);
  document.body.classList.toggle('picking', on);
  if (on) toast('Cliquez deux points sur le modèle.');
  drawOverlay();
}

let labelItems = [], labelTimer = 0;
function scheduleLabels() {
  clearTimeout(labelTimer);
  labelTimer = setTimeout(() => { computeLabels(); drawOverlay(); }, 90);
}
// Les plus grandes pieces dont le centre est le plus proche de la camera, une par nom.
function computeLabels() {
  labelItems = [];
  if (!state.labels || quiz.active) return;
  const seen = new Set();
  const candidates = viewer.parts.filter(p => p && p.mesh.visible && !p.ghost)
    .map(p => ({ p, size: p.box.getSize(new THREE.Vector3()).lengthSq() / Math.max(0.2, viewer.camera.position.distanceTo(p.center)) }))
    .sort((a, b) => b.size - a.size);
  for (const { p } of candidates) {
    if (labelItems.length >= (window.innerWidth < 860 ? 10 : 28)) break;
    const point = p.center.clone().add(p.offset);
    if (viewer.plane.distanceToPoint(point) < 0) continue;
    const name = label(meta.parts[p.index]);
    if (seen.has(name)) continue;
    seen.add(name);
    labelItems.push({ name, point });
  }
}
function stack(wanted, height, top, bottom) {
  const order = wanted.map((_, i) => i).sort((a, b) => wanted[a] - wanted[b]);
  const out = new Array(wanted.length);
  let next = top;
  for (const i of order) { out[i] = Math.max(wanted[i], next); next = out[i] + height; }
  let limit = bottom;
  for (const i of order.slice().reverse()) { out[i] = Math.max(top, Math.min(out[i], limit - height)); limit = out[i]; }
  return out;
}
const SVG = 'http://www.w3.org/2000/svg';
function svg(name, attributes) {
  const node = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  return node;
}
function drawOverlay() {
  const lines = $('lines'), labels = $('labels');
  lines.replaceChildren();
  labels.replaceChildren();
  if (labelItems.length) {
    const placed = labelItems.map(l => ({ ...l, at: viewer.project(l.point) })).filter(l => l.at.front);
    const xs = placed.map(l => l.at.x);
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    const small = window.innerWidth < 860;
    const low = small ? 6 : $('systems').getBoundingClientRect().right + 12;
    const high = small ? window.innerWidth - 6 : $('views').getBoundingClientRect().left - 12;
    for (const side of [0, 1]) {
      const members = placed.filter(l => (l.at.x < mean) === (side === 0));
      const rows = stack(members.map(l => l.at.y - 9), 22, 74, window.innerHeight - 100);
      members.forEach((l, k) => {
        const span = el('span', l.name);
        labels.append(span);
        const w = span.offsetWidth;
        const ideal = side === 0 ? Math.min(...xs) - 50 - w : Math.max(...xs) + 50;
        const x = Math.max(low, Math.min(ideal, high - w));
        span.style.left = `${x}px`;
        span.style.top = `${rows[k]}px`;
        lines.append(svg('line', { x1: l.at.x, y1: l.at.y, x2: side === 0 ? x + w + 2 : x - 2, y2: rows[k] + 10 }));
      });
    }
  }
  if (state.measure?.points.length) {
    const at = state.measure.points.map(p => viewer.project(p));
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

// ---------------- Divers
let toastTimer = 0;
function toast(text) {
  const node = $('toast');
  node.textContent = text;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.hidden = true; }, 3400);
}

// L'image enregistree porte la mention de la source exigee par la licence des modeles.
async function saveImage(canvas) {
  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  const g = out.getContext('2d');
  // Le canevas 3D est transparent : le fond choisi est dessine dans l'image.
  const stage = viewer.stage;
  const fill = g.createRadialGradient(out.width / 2, out.height * 0.4, 0, out.width / 2, out.height * 0.4, Math.hypot(out.width, out.height) * 0.6);
  stage.stops.forEach((color, i) => fill.addColorStop([0, 0.5, 1][i], color));
  g.fillStyle = fill;
  g.fillRect(0, 0, out.width, out.height);
  g.drawImage(canvas, 0, 0);
  const size = Math.max(11, Math.round(out.width / 110));
  g.font = `${size}px system-ui, sans-serif`;
  g.fillStyle = stage.credit;
  g.textAlign = 'right';
  const credit = document.body.classList.contains('studio')
    ? 'ANATOMIA MD · Human Reference Atlas (HuBMAP), CC BY 4.0'
    : 'ANATOMIA MD · BodyParts3D © DBCLS, CC BY-SA 2.1 JP';
  g.fillText(credit, out.width - size, out.height - size);
  const blob = await new Promise(done => out.toBlob(done, 'image/png'));
  const filename = `anatomia-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
  try {
    if (window.claude) {
      const downloads = await window.claude.use('downloads');
      if (!downloads) return toast('Le téléchargement n’est pas disponible dans cette vue.');
      await downloads.save({ filename, data: blob });
    } else {
      const url = URL.createObjectURL(blob);
      el('a', null, { href: url, download: filename }).click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
    toast('Image enregistrée.');
  } catch {
    toast('Image non enregistrée.');
  }
}
function capture() {
  if (document.body.classList.contains('studio')) return studio.capture();
  viewer.render(true);
  return saveImage(viewer.canvas);
}

// ---------------- Modes : corps entier ou organe detaille
// Structure du corps entier -> organe disponible dans l'atelier.
const STUDIO_OF = [
  [/heart/, 'coeur'], [/brain|cerebr|cerebell|thalam|pons|medulla oblongata|hippocamp/, 'cerveau'], [/kidney|ureter/, 'reins'],
  [/liver|gallbladder|bile/, 'foie'], [/lung|bronch|trachea/, 'poumons'], [/eyeball|cornea|\blens\b|iris/, 'oeil'],
  [/colon|jejunum|ileum|duodenum|pancreas|intestine|rectum/, 'digestif'], [/bladder|prostate|urethra|seminal|deferent|vas deferens/, 'pelvis'],
  [/patella|menisc/, 'genou'], [/spinal cord|vertebra/, 'rachis'], [/spleen/, 'rate'],
];
const studioOf = concept => concept && STUDIO_OF.find(([re]) => re.test(concept.en))?.[1];

async function setMode(mode, organ) {
  const toStudio = mode === 'studio';
  if (toStudio && !studio) return toast('Les organes détaillés se chargent encore.');
  if (toStudio) leaveModes(); else quiz.stop();
  document.body.classList.toggle('studio', toStudio);
  document.body.classList.remove('present');
  $('s-present').classList.remove('on');
  $('mode-studio').classList.toggle('on', toStudio);
  $('mode-body').classList.toggle('on', !toStudio);
  $('tip').hidden = true;
  if (toStudio) await (organ ? studio.open(organ) : studio.show());
  else { viewer.resize(); scheduleLabels(); }
}

function syncClip() {
  for (const b of $('axes').children) b.classList.toggle('on', Number(b.dataset.axis) === state.clip.axis);
  $('clip-pos').value = state.clip.position;
  $('clip-tilt').value = state.clip.tilt;
  $('clip-flip').classList.toggle('on', state.clip.flip);
  $('btn-clip').classList.toggle('on', !!state.clip.axis || !$('pop-clip').hidden);
}
function popover(id) {
  const open = $(id).hidden;
  for (const other of ['pop-clip', 'pop-explode']) $(other).hidden = true;
  $(id).hidden = !open;
  $('systems').classList.remove('open');
  syncClip();
  $('btn-explode').classList.toggle('on', !$('pop-explode').hidden || state.explode > 0);
}

function click(event) {
  const hit = viewer.pick(event.clientX, event.clientY);
  if (state.measure) {
    if (!hit) return;
    if (state.measure.points.length >= 2) state.measure.points = [];
    state.measure.points.push(hit.point);
    drawOverlay();
    return;
  }
  if (quiz.active) { if (hit && quiz.finding) quiz.picked(hit.index, label(conceptOfPart(hit.index))); return; }
  if (state.tour) return;
  state.reveal = false;
  if (!hit) { if (!event.ctrlKey) select([], null); return; }
  if (event.ctrlKey || event.metaKey) {
    const next = new Set(state.selection);
    if (!next.delete(hit.index)) next.add(hit.index);
    const els = [...next];
    select(els, els.length ? { id: 'sélection', en: 'multiple selection', fr: `Sélection de ${els.length}`, els, set: next } : null);
    return;
  }
  select([hit.index], conceptOfPart(hit.index));
}

function bind() {
  const canvas = viewer.canvas;
  let down = null, last = 0, hoverAt = 0;
  canvas.addEventListener('pointerdown', e => {
    down = { x: e.clientX, y: e.clientY, button: e.button };
    viewer.flight = null;
    for (const id of ['pop-clip', 'pop-explode']) $(id).hidden = true;
    $('systems').classList.remove('open');
    $('results').hidden = true;
  });
  canvas.addEventListener('pointerup', e => {
    if (!down || down.button !== 0 || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { down = null; return; }
    down = null;
    const now = performance.now(), twice = now - last < 320;
    last = now;
    if (twice && !state.measure && !quiz.active && !state.tour) { isolate(); return; }
    click(e);
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const tip = $('tip');
    if (e.buttons || performance.now() - hoverAt < 70) { if (e.buttons) tip.hidden = true; return; }
    hoverAt = performance.now();
    const hit = viewer.pick(e.clientX, e.clientY);
    viewer.setHover(hit ? hit.index : null);
    tip.hidden = !hit || quiz.active;
    if (hit) {
      tip.textContent = label(meta.parts[hit.index]);
      tip.style.left = `${Math.min(e.clientX + 16, window.innerWidth - tip.offsetWidth - 8)}px`;
      tip.style.top = `${e.clientY + 16}px`;
    }
  });
  canvas.addEventListener('pointerleave', () => { $('tip').hidden = true; viewer.setHover(null); });

  viewer.controls.addEventListener('change', () => {
    $('labels').style.opacity = 0.25;
    clearTimeout(labelTimer);
    drawOverlay();
    labelTimer = setTimeout(() => { $('labels').style.opacity = 1; computeLabels(); drawOverlay(); }, 180);
  });
  let exploding = false;
  viewer.onFrame.push(now => {
    if (state.tour?.playing && now - state.tour.clock > 6000) showStep(state.tour.step + 1);
    const moving = viewer.parts.some(p => p && p.offset.distanceToSquared(p.goal) > 1e-8);
    if (exploding && !moving) scheduleLabels();
    exploding = moving;
  });

  $('q').addEventListener('input', e => search(e.target.value));
  $('q').addEventListener('focus', e => e.target.select());
  $('q').addEventListener('blur', () => setTimeout(() => { $('results').hidden = true; }, 120));
  $('q').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      cursor = Math.max(0, Math.min(ranked.length - 1, cursor + (e.key === 'ArrowDown' ? 1 : -1)));
      renderResults(e.target.value);
    } else if (e.key === 'Enter') pickResult(cursor);
    else if (e.key === 'Escape') { $('results').hidden = true; e.target.blur(); }
    e.stopPropagation();
  });

  $('presets').replaceChildren(...PRESETS.map(p => el('button', p.name, { onclick: () => preset(p) })));
  $('tour-list').replaceChildren(...meta.tours.map(t => {
    const button = el('button', null, { onclick: () => startTour(t) });
    button.append(el('span', t.title), el('small', `${t.steps.length} étapes`));
    return button;
  }));
  for (const b of $('views').children) b.onclick = () => viewer.flyTo(viewer.visibleBox(), new THREE.Vector3(...VIEWS[b.dataset.view]));

  $('act-isolate').onclick = isolate;
  $('act-hide').onclick = hideSelection;
  $('act-context').onclick = () => {
    state.context = !(state.context || state.reveal);
    state.reveal = false;
    if (state.context) { remember(); state.isolated = null; }
    state.isolatedQuiet = false;
    refresh();
  };
  $('act-focus').onclick = () => frameSelection();
  $('info-close').onclick = () => { select([], null); };

  $('btn-clip').onclick = () => popover('pop-clip');
  $('btn-explode').onclick = () => popover('pop-explode');
  for (const b of $('axes').children) b.onclick = () => {
    const axis = Number(b.dataset.axis);
    state.clip.axis = state.clip.axis === axis ? 0 : axis;
    syncClip(); refresh();
  };
  $('clip-pos').oninput = e => { state.clip.position = Number(e.target.value); if (!state.clip.axis) state.clip.axis = 2; syncClip(); refresh(); };
  $('clip-tilt').oninput = e => { state.clip.tilt = Number(e.target.value); refresh(); };
  $('clip-flip').onclick = () => { state.clip.flip = !state.clip.flip; syncClip(); refresh(); };
  $('clip-off').onclick = () => { state.clip.axis = 0; syncClip(); refresh(); };
  $('explode').oninput = e => {
    const first = state.explode === 0;
    state.explode = Number(e.target.value);
    setMeasure(false);
    refresh();
    if (first || state.explode === 0) viewer.flyTo(viewer.visibleBox());
  };
  $('explode').onchange = () => viewer.flyTo(viewer.visibleBox());

  $('btn-measure').onclick = () => {
    if (state.explode) return toast('Mesure impossible en vue éclatée.');
    const on = !state.measure;
    leaveModes();
    setMeasure(on);
  };
  $('btn-labels').onclick = () => { state.labels = !state.labels; $('btn-labels').classList.toggle('on', state.labels); computeLabels(); drawOverlay(); };
  $('btn-spin').onclick = () => {
    viewer.controls.autoRotate = !viewer.controls.autoRotate;
    viewer.controls.autoRotateSpeed = 1.2;
    $('btn-spin').classList.toggle('on', viewer.controls.autoRotate);
  };
  $('btn-undo').onclick = undo;
  $('btn-reset').onclick = reset;
  $('btn-systems').onclick = () => { $('info').classList.remove('open'); $('systems').classList.toggle('open'); };
  $('btn-capture').onclick = capture;
  $('btn-help').onclick = () => $('help').showModal();
  $('btn-share').onclick = share;
  for (const b of document.querySelectorAll('.report')) b.onclick = report;

  $('btn-quiz-find').onclick = () => startQuiz('find');
  $('btn-quiz-name').onclick = () => startQuiz('name');
  $('tour-prev').onclick = () => showStep(state.tour.step - 1);
  $('tour-next').onclick = () => showStep(state.tour.step + 1);
  $('tour-play').onclick = () => { state.tour.playing = !state.tour.playing; state.tour.clock = performance.now(); $('tour-play').classList.toggle('on', state.tour.playing); };
  $('tour-quit').onclick = () => { leaveModes(); viewer.flyTo(viewer.visibleBox()); };

  window.addEventListener('resize', () => { viewer.resize(); scheduleLabels(); });
  $('mode-body').onclick = () => setMode('body');
  $('mode-studio').onclick = () => setMode('studio');
  $('act-studio').onclick = () => setMode('studio', studioOf(state.concept));
  window.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return;
    if (document.body.classList.contains('studio')) {
      if (e.key === 'Escape') {
        if (quiz.active) quiz.stop();
        document.body.classList.remove('present');
        $('s-present').classList.remove('on');
      }
      return;
    }
    if (e.target instanceof HTMLInputElement && e.target.type !== 'range') return;
    if (e.target instanceof HTMLTextAreaElement) return;
    if (quiz.active && e.key !== 'Escape') return;
    const key = e.key.toLowerCase();
    const views = ['front', 'back', 'right', 'left', 'top'];
    if (key === '/') { e.preventDefault(); $('q').focus(); }
    else if ((e.ctrlKey || e.metaKey) && key === 'z') { e.preventDefault(); undo(); }
    else if (e.ctrlKey || e.metaKey || e.altKey) return;
    else if (key === 'i') isolate();
    else if (key === 'h') hideSelection();
    else if (key === 'f') frameSelection();
    else if (key === 't') $('btn-labels').click();
    else if (key === 'm') $('btn-measure').click();
    else if (views[Number(key) - 1]) viewer.flyTo(viewer.visibleBox(), new THREE.Vector3(...VIEWS[views[Number(key) - 1]]));
    else if (key === ' ' && state.tour) { e.preventDefault(); showStep(state.tour.step + 1); }
    else if (key === 'backspace' && state.tour) showStep(state.tour.step - 1);
    else if (key === 'escape') {
      if (state.tour || quiz.active || state.measure) leaveModes();
      else if (state.selection.size) select([], null);
    }
  });
}

// ---------------- Partage et signalement
function share() {
  if (document.body.classList.contains('studio')) {
    const view = studio.snapshot();
    return view && showShare({ ...view, cam: encodeCamera(studio.viewer) }, toast);
  }
  const concept = state.concept && conceptByName.get(state.concept.en) === state.concept ? state.concept : null;
  const c = state.clip;
  showShare({
    m: 'c', l: state.layers.join(''), s: concept?.en || '', iso: state.isolated && concept ? 1 : '',
    r: !state.isolated && (state.reveal || state.context) ? 1 : '', x: state.explode || '',
    cl: c.axis ? [c.axis, c.position, c.tilt, c.flip ? 1 : 0].join(',') : '',
    t: state.tour ? meta.tours.findIndex(t => t.title === state.tour.title) : '', e: state.tour ? state.tour.step : '',
    cam: encodeCamera(viewer),
  }, toast);
}

// Un lien peut venir de n'importe qui : chaque valeur est verifiee avant usage.
async function restore(view) {
  if (view.m === 'o') {
    if (!studio) return;
    await setMode('studio', view.o);
    if (await studio.restore(view)) setTimeout(() => decodeCamera(studio.viewer, view.cam), 60);
    return;
  }
  await setMode('body');
  reset();
  if (/^[012]{8}$/.test(view.l || '')) state.layers = [...view.l].map(Number);
  const concept = conceptByName.get(view.s);
  if (concept) {
    for (const i of concept.els) if (state.layers[meta.parts[i].layer] === 2) state.layers[meta.parts[i].layer] = 0;
    select(concept.els, concept);
    state.reveal = view.r === '1';
    if (view.iso === '1') isolate();
  }
  state.explode = Math.min(1, Math.max(0, Number(view.x) || 0));
  $('explode').value = state.explode;
  const [axis, position, tilt, flip] = (view.cl || '').split(',').map(Number);
  if ([1, 2, 3].includes(axis)) Object.assign(state.clip, { axis, position: position || 0, tilt: Number.isFinite(tilt) ? tilt : 0.5, flip: flip === 1 });
  syncClip();
  refresh();
  const tour = meta.tours[Number(view.t)];
  if (view.t !== undefined && tour) { startTour(tour); showStep(Number(view.e) || 0); }
  setTimeout(() => decodeCamera(viewer, view.cam), 60);
}

function report() {
  const studioMode = document.body.classList.contains('studio');
  const subject = studioMode ? studio.subject()
    : state.concept ? `${label(state.concept)} (${state.concept.en}, ${state.concept.id}) — BodyParts3D 3.0` : 'Corps entier';
  const contact = account?.config.contact;
  $('report-text').value = `Structure : ${subject}\nRemarque : `;
  $('report-note').textContent = contact ? `Le message s’ouvrira dans votre messagerie, à l’adresse ${contact}.`
    : 'Aucune adresse de contact n’est encore configurée : le texte sera copié, à transmettre à la personne qui vous a fourni l’application.';
  $('report-send').textContent = contact ? 'Envoyer' : 'Copier le texte';
  $('report-send').onclick = async () => {
    const text = $('report-text').value;
    if (contact) location.href = `mailto:${contact}?subject=${encodeURIComponent('Anatomia MD : erreur à vérifier')}&body=${encodeURIComponent(text)}`;
    else {
      try { await navigator.clipboard.writeText(text); toast('Texte copié.'); } catch { return toast('Copie impossible : sélectionnez le texte à la main.'); }
    }
    $('report-dialog').close();
  };
  $('report-close').onclick = () => $('report-dialog').close();
  $('report-dialog').showModal();
}

// ---------------- Demarrage
function welcome() {
  const seen = () => { try { return localStorage.getItem('anatomia.intro'); } catch { return '1'; } };
  if (seen()) return;
  const dialog = $('intro');
  dialog.addEventListener('close', () => { try { localStorage.setItem('anatomia.intro', '1'); } catch { /* sans memoire */ } });
  for (const door of dialog.querySelectorAll('[data-door]')) door.onclick = () => {
    dialog.close();
    if (door.dataset.door === 'organs') setMode('studio');
    else if (door.dataset.door === 'quiz') startQuiz('find');
  };
  dialog.showModal();
}

function setupInstall() {
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http') || embedded('atlas')) return;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    $('btn-install').hidden = false;
    $('btn-install').onclick = async () => { await event.prompt(); $('btn-install').hidden = true; };
  });
}

async function main() {
  meta = await readJson('atlas');
  buildConcepts();
  try {
    viewer = new Viewer($('view'), meta);
  } catch (error) {
    $('load-text').textContent = 'Ce navigateur ne peut pas afficher la 3D (WebGL 2 indisponible).';
    throw error;
  }
  viewer.loading = true;
  viewer.margin = 1.36; // place pour l'en-tete et la barre d'outils
  prefs = createPrefs({
    onChange(p, changed) {
      for (const v of [viewer, studio?.viewer]) {
        if (!v) continue;
        if (changed === null || changed === 'stage') v.setStage(p.stage);
        if (changed === null || changed === 'quality') v.setQuality(p.quality);
      }
      if (changed === 'text') { scheduleLabels(); studio?.scheduleLabels(); }
    },
  });
  prefs.apply();
  viewer.start();
  bind();
  setupInstall();
  // En ligne (artefact), le bouton Image n'apparait que si la page a le droit d'enregistrer des fichiers.
  if (window.claude) {
    Promise.resolve().then(() => window.claude.use('downloads')).then(
      downloads => { $('btn-capture').hidden = !downloads; },
      () => { $('btn-capture').hidden = true; });
  }
  // Le squelette d'abord, pour voir quelque chose au plus vite ; la suite arrive pendant qu'on explore.
  const order = [2, 6, 3, 4, 5, 7, 1, 0].filter(l => meta.files[l]);
  const total = order.reduce((n, l) => n + meta.files[l].bytes, 0);
  const front = new THREE.Vector3(0.16, 0.04, 1);
  let done = 0, moved = false, first = true;
  viewer.canvas.addEventListener('pointerdown', () => { moved = true; }, { once: true });
  viewer.canvas.addEventListener('wheel', () => { moved = true; }, { once: true, passive: true });
  for (const layer of order) {
    const text = `Chargement : ${LAYERS[layer].name.toLowerCase()} · ${Math.round(done / total * 100)} %`;
    $(first ? 'load-text' : 'streaming').textContent = text;
    await viewer.addLayer(layer, await readBinary(`layer${layer}`));
    done += meta.files[layer].bytes;
    $('load-bar').style.width = `${done / total * 100}%`;
    refresh();
    if (first) {
      first = false;
      viewer.flyTo(viewer.visibleBox(), front, true);
      $('loading').classList.add('done');
      $('streaming').hidden = false;
    }
  }
  $('streaming').hidden = true;
  viewer.loading = false;
  if (!moved) viewer.flyTo(viewer.visibleBox(), front);

  catalog = await readJson('organs');
  account = await createAccount({ toast, onPlan: () => studio?.renderList() });
  studio = createStudio({
    catalog, cards: meta.cards, toast, save: saveImage, quiz,
    locked: id => account.locked(id),
    onLocked: () => account.offers(),
    onViewer: v => { v.setStage(prefs.get().stage); v.setQuality(prefs.get().quality); },
    loadOrgan: id => {
      const organ = catalog.organs.find(o => o.id === id);
      const url = organ.premium ? `api/organ?id=${id}&v=${VERSION.slice(3)}` : `data/organ_${id}.bin${VERSION}`;
      return readBinary(`organ_${id}`, url);
    },
  });
  // Acces pour les essais automatises.
  window.atlas = { state, viewer, concepts, choose, startTour, startQuiz, preset, PRESETS, refresh, isolate, reset, studio, setMode, quiz, account, prefs };

  const view = readView(location.hash);
  if (view) await restore(view);
  else if (!location.hash) welcome();
  window.addEventListener('hashchange', () => { const next = readView(location.hash); if (next) restore(next); });
}

main().catch(error => {
  console.error(error);
  $('load-text').textContent = 'Le chargement a échoué. Rechargez la page.';
});
