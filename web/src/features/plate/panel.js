// Planche legendee : la vue du moment devient une page a imprimer, legendee d'apres ce qui s'y voit vraiment.
import { state } from '../../core/app.js';
import { $, el } from '../../core/dom.js';
import { cap, label } from '../../core/text.js';
import { read, write } from '../../core/store.js';
import { inStudio } from '../../body/modes.js';
import { activeViewer } from '../render-mode.js';
import { addCommands } from '../commands.js';
import { creditLine, saveFile, stamp } from '../capture.js';
import { PAGES, drawPlate, frames } from './draw.js';
import { pdf } from './pdf.js';

const KEY = 'anatomia.planche', DEFAULTS = { mode: 'noms', look: 'gravure', page: 'portrait', count: 16 };
let options = null, shot = null, names = [], busy = 0;

// Part de l'ecran que l'utilisateur regarde : entre les panneaux, sous l'en-tete, au-dessus de la barre.
function framed(viewer) {
  const canvas = viewer.canvas.getBoundingClientRect(), left = [], right = [];
  if (!inStudio()) {
    for (const [id, edge] of [['systems', left], ['info', right], ['views', right]]) { const box = $(id).getBoundingClientRect(); if (box.width && box.width < canvas.width / 2) edge.push(box); }
    const x = Math.max(0, ...left.map(b => b.right)), end = Math.min(canvas.right, ...right.map(b => b.left)), y = 66, bottom = Math.min(canvas.bottom, $('dock').getBoundingClientRect().top || canvas.bottom);
    if (end - x > 200) return { x: x - canvas.left, y: y - canvas.top, width: end - x, height: bottom - y };
  }
  return { x: 0, y: 0, width: canvas.width, height: canvas.height };
}

function photograph() {
  const viewer = activeViewer(), f = frames(options.page, options.mode);
  const { picture, seen } = viewer.shoot(f.figure.width, Math.round(f.figure.height), framed(viewer), f.inner, options.look);
  // Une ligne par nom, la plus grande plage visible l'emporte ; ce qui passe sous les colonnes de noms est ecarte.
  const low = f.inner.x / f.figure.width - 0.02, found = new Map(), chosen = !inStudio() && state.selection.size > 1 ? state.selection : null;
  for (const s of seen) {
    if (s.x < low || s.x > 1 - low || s.area < 6e-5 || (chosen && !chosen.has(s.index))) continue;
    const name = label(viewer.meta.parts[s.index]).replace(/ [ab]$/, ''); // morceaux d'un meme vaisseau dans le modele
    if (!found.has(name)) found.set(name, { name, text: name, x: s.x, y: s.y });
  }
  const kept = new Map(names.map(n => [n.name, n]));
  names = [...found.values()].map(n => ({ ...n, text: kept.get(n.name)?.text ?? n.text, off: kept.get(n.name)?.off || false }));
  shot = picture;
}

const listed = () => names.filter(n => !n.off).slice(0, options.count).sort((a, b) => a.y - b.y).map(n => ({ name: n.text.trim() || n.name, x: n.x, y: n.y }));
const paint = (canvas, answers) => drawPlate(canvas, { ...options, title: $('plate-title').value.trim() || 'Planche anatomique', credit: creditLine(), picture: shot, items: listed(), answers });

function show() {
  for (const group of $('plate').querySelectorAll('[data-plate]')) for (const b of group.children) { const on = b.dataset.value === options[group.dataset.plate]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
  $('plate-count').value = options.count;
  $('plate-number').textContent = Math.min(options.count, names.filter(n => !n.off).length);
  $('plate-answers').closest('label').hidden = options.mode !== 'muette';
  const active = names.filter(n => !n.off).slice(0, options.count);
  $('plate-list').replaceChildren(...names.filter(n => n.off || active.includes(n)).map(n => {
    const box = el('input', null, { type: 'checkbox', checked: !n.off, ariaLabel: `Légender : ${n.name}`, onchange: e => { n.off = !e.target.checked; show(); } });
    const text = el('input', null, { type: 'text', value: n.text, maxLength: 80, ariaLabel: `Nom affiché pour ${n.name}`, oninput: e => { n.text = e.target.value; clearTimeout(busy); busy = setTimeout(() => paint($('plate-canvas')), 250); } });
    const item = el('li'); item.append(box, text); return item;
  }));
  paint($('plate-canvas'));
}

// Un tour de main au navigateur, pour que le message s'affiche avant le calcul.
async function refresh() {
  $('plate-busy').textContent = 'Mise en page…';
  await new Promise(done => setTimeout(done, 30));
  try { photograph(); show(); $('plate-busy').textContent = names.length ? '' : 'Aucune structure pleine dans la vue : fermez, puis rapprochez-vous ou affichez un système.'; }
  catch (error) { console.error(error); $('plate-busy').textContent = 'La planche n’a pas pu être calculée. Essayez le format Diapo, plus léger.'; }
}

export async function openPlate() {
  options = { ...DEFAULTS, ...read(KEY, {}) };
  names = [];
  $('prefs').hidden = true;
  const organ = inStudio() ? $('studio-title').textContent : '';
  $('plate-title').value = organ || (state.concept && state.selection.size ? cap(label(state.concept)) : 'Anatomie du corps humain');
  $('plate').showModal();
  await refresh();
}

const jpeg = canvas => new Promise(done => canvas.toBlob(async b => done({ jpeg: new Uint8Array(await b.arrayBuffer()), width: canvas.width, height: canvas.height }), 'image/jpeg', 0.93));
const sheets = () => (options.mode === 'muette' && $('plate-answers').checked ? [false, true] : [false]);
const file = extra => `planche${extra}-${stamp()}`;

async function savePdf() {
  const pages = [];
  for (const answers of sheets()) { const canvas = document.createElement('canvas'); paint(canvas, answers); pages.push(await jpeg(canvas)); }
  await saveFile(new Blob([pdf(pages, PAGES[options.page].points, $('plate-title').value)], { type: 'application/pdf' }), `${file('')}.pdf`, 'PDF enregistré.');
}
async function savePng() {
  for (const answers of sheets()) {
    const canvas = document.createElement('canvas'); paint(canvas, answers);
    const blob = await new Promise(done => canvas.toBlob(done, 'image/png'));
    await saveFile(blob, `${file(answers ? '-corrige' : '')}.png`, 'Image enregistrée.');
  }
}

export function bindPlate() {
  $('plate').addEventListener('click', e => {
    const b = e.target.closest('[data-plate] [data-value]');
    if (!b) return;
    options[b.parentElement.dataset.plate] = b.dataset.value;
    write(KEY, options);
    refresh();
  });
  $('plate-count').oninput = e => { options.count = Number(e.target.value); write(KEY, options); show(); };
  $('plate-title').oninput = () => { clearTimeout(busy); busy = setTimeout(() => paint($('plate-canvas')), 250); };
  $('plate').addEventListener('close', () => { shot = null; });
  $('plate-pdf').onclick = savePdf;
  $('plate-png').onclick = savePng;
  $('btn-plate').onclick = $('open-plate').onclick = openPlate;
  addCommands(() => [{ group: 'Outil', title: 'Planche légendée (PDF ou image)', keywords: 'legende imprimer muette controle numeros schema gravure', run: openPlate }]);
}
