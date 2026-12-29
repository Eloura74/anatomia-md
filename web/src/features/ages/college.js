// Activites du college : enquetes, laboratoire de l'effort, schemas a legender. Un cahier s'ouvre a gauche, le modele reste a droite.
import * as THREE from 'three';
import { app, state } from '../../core/app.js';
import { $, el } from '../../core/dom.js';
import { CREDIT, level } from '../../core/level.js';
import { label } from '../../core/text.js';
import { read, write } from '../../core/store.js';
import { refresh } from '../../body/visibility.js';
import { leaveModes, setMode, syncClip } from '../../body/modes.js';
import { reset, showSheet } from '../../body/selection.js';
import { addCommands } from '../commands.js';
import { startPhysiology, stopPhysiology } from '../physiology/player.js';
import { LAB, startLab, stopLab } from './labo.js';
import { LYCEE, startGlucose, startReflex, startSarcomere, stopLycee } from './lycee.js';

const KEY = 'anatomia.enquetes';
const play = () => app.meta.levels[level].play;
const shuffle = list => list.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
const done = () => read(KEY, {});
let concepts = [], markers = null;
const find = name => concepts.find(c => c.en === name) || concepts.find(c => c.en === `right ${name}`);

const nameOf = concept => (concept.card ? concept.card.title : label(concept).replace(/ (droite?|gauche)$/, '').replace(/^./, s => s.toUpperCase()));

// ---- Le cahier
function book(title, nodes, { back } = {}) {
  const panel = $('cahier');
  panel.hidden = false;
  if (!document.body.classList.contains('working')) { document.body.classList.add('working'); window.dispatchEvent(new Event('resize')); }
  const head = el('header');
  head.append(el('h3', title), el('button', 'Fermer', { onclick: closeBook }));
  panel.replaceChildren(head, ...nodes.filter(Boolean), ...(back ? [el('button', back[0], { className: 'link', onclick: back[1] })] : []));
  panel.scrollTop = 0;
  aside();
}
// Le modele se centre dans la place laissee par le cahier.
function aside() {
  const { width } = $('cahier').getBoundingClientRect(), w = window.innerWidth;
  app.viewer.shift(w > 860 ? -(width + 14) / w : 0, 0);
}
function calm() {
  stopLab();
  stopLycee();
  stopPhysiology();
  dropMarkers();
  Object.assign(state.clip, { axis: 0 });
  syncClip();
}
export function closeBook() {
  calm();
  $('cahier').hidden = true;
  document.body.classList.remove('working');
  window.dispatchEvent(new Event('resize'));
  app.viewer.shift();
  reset();
  list();
}

// Montre seulement ces structures, avec le squelette en verre pour se reperer.
function display(names, { solid = null, view = [0.1, 0.03, 1], bones = true } = {}) {
  const wanted = new Set(names.flatMap(n => find(n)?.els || [])), { meta, viewer } = app;
  showSheet(null);
  state.selection = new Set(); state.hidden = new Set(); state.context = state.reveal = false; state.explode = 0;
  const own = new Set([...wanted].map(i => meta.parts[i].layer));
  state.layers = state.layers.map((_, l) => (own.has(l) || solid?.includes(l) ? 0 : l === 2 && bones ? 1 : 2));
  state.isolated = new Set(meta.parts.flatMap((p, i) => (wanted.has(i) || solid?.includes(p.layer) || (bones && p.layer === 2 && !own.has(2)) ? [i] : [])));
  state.isolatedQuiet = true;
  refresh();
  const box = viewer.visibleBox(i => (solid ? !viewer.parts[i].ghost : wanted.has(i)));
  viewer.flyTo(box.expandByScalar(0.04), new THREE.Vector3(...view));
  return wanted;
}

// ---- Enquetes : une idee de depart, des indices a observer, une conclusion a completer
function choices(options, right, onDone) {
  const box = el('div', null, { className: 'answers' });
  for (const text of shuffle(options)) box.append(el('button', text, { onclick: e => {
    const ok = text === right;
    e.currentTarget.classList.add(ok ? 'right' : 'wrong');
    if (!ok) { e.currentTarget.disabled = true; return onDone(false); }
    for (const b of box.children) b.disabled = true;
    onDone(true);
  } }));
  return box;
}

export async function openInquiry(id) {
  const q = play().inquiries.find(x => x.id === id);
  await setMode('body');
  leaveModes();
  calm();
  const work = { idea: null, seen: new Set(), faults: 0 };
  const start = () => book(q.title, [
    el('p', q.story, { className: 'story' }), el('h4', 'À ton avis ?'),
    (() => { const box = el('div', null, { className: 'answers' }); for (const idea of q.ideas) box.append(el('button', idea.text, { onclick: () => { work.idea = idea; board(); } })); return box; })(),
    el('p', 'C’est ton hypothèse : elle peut être fausse, l’enquête servira à le savoir.', { className: 'hint' }), el('p', CREDIT, { className: 'meta' })]);
  function board() {
    const rows = el('ol', null, { className: 'clues' });
    q.clues.forEach((clue, n) => { const row = el('li'), b = el('button', null, { onclick: () => look(n) }); b.append(el('b', clue.title), el('small', work.seen.has(n) ? 'Observé' : 'À observer')); b.classList.toggle('done', work.seen.has(n)); row.append(b); rows.append(row); });
    book(q.title, [el('p', `Ton hypothèse : ${work.idea.text.toLowerCase()}.`, { className: 'idea' }), el('h4', 'Observe les indices'), rows,
      work.seen.size === q.clues.length ? el('button', 'Écrire la conclusion', { className: 'primary wide', onclick: conclude }) : el('p', `${work.seen.size} indice${work.seen.size > 1 ? 's' : ''} sur ${q.clues.length}.`, { className: 'hint' })]);
  }
  async function look(n) {
    const clue = q.clues[n];
    calm();
    if (clue.kind === 'anim') await startPhysiology(clue.what);
    else if (clue.kind === 'voir') display(clue.what);
    else if (clue.kind === 'coupe') cut(clue.what);
    const note = el('p', '', { className: 'hint', role: 'status' }), next = el('button', 'Indice suivant', { className: 'primary wide', hidden: true, onclick: () => { calm(); board(); } });
    const lab = clue.kind === 'labo' ? el('div', null, { id: 'lab-here' }) : null;
    book(q.title, [el('h4', clue.title), el('p', clue.text), lab, el('p', clue.question, { className: 'question' }),
      choices([clue.right, ...clue.wrong], clue.right, ok => { if (!ok) { work.faults++; note.textContent = 'Observe encore, puis réessaie.'; return; } work.seen.add(n); note.textContent = 'C’est noté.'; next.hidden = false; next.textContent = work.seen.size === q.clues.length ? 'Tous les indices sont réunis' : 'Indice suivant'; }), note, next],
    { back: ['Revenir aux indices', () => { calm(); board(); }] });
    if (lab) await startLab(lab);
  }
  function conclude() {
    const text = el('p', null, { className: 'gaps' }), picks = [];
    for (const piece of q.end) {
      if (typeof piece === 'string') { text.append(piece); continue; }
      const pick = el('select');
      pick.setAttribute('aria-label', 'Mot manquant');
      pick.append(el('option', '…', { value: '' }), ...shuffle(piece).map(w => el('option', w, { value: w })));
      picks.push([pick, piece[0]]);
      text.append(pick);
    }
    const note = el('p', '', { className: 'hint', role: 'status' });
    const check = el('button', 'Vérifier', { className: 'primary wide', onclick: () => {
      let wrong = 0;
      for (const [pick, right] of picks) { const ok = pick.value === right; pick.classList.toggle('right', ok); pick.classList.toggle('wrong', !ok); if (!ok) wrong++; }
      if (wrong) { work.faults++; note.textContent = `${wrong} mot${wrong > 1 ? 's' : ''} à revoir.`; return; }
      const all = done(); all[q.id] = Date.now(); write(KEY, all);
      const right = q.ideas.find(i => i.right), sentence = q.end.map(p => (typeof p === 'string' ? p : p[0])).join('');
      book('Enquête résolue', [el('p', sentence, { className: 'story' }), el('h4', 'Et ton hypothèse ?'),
        el('p', work.idea === right ? `Tu avais pensé : « ${work.idea.text} ». L’enquête va dans ce sens.` : `Tu avais pensé : « ${work.idea.text} ». L’enquête montre plutôt : « ${right.text} ». Changer d’avis devant des observations, c’est la démarche scientifique.`),
        el('button', 'Copier ma conclusion', { className: 'wide', onclick: e => { const b = e.currentTarget; navigator.clipboard?.writeText(`${q.title}\n${sentence}`).then(() => { b.textContent = 'Copiée'; }, () => { b.textContent = 'Copie impossible ici'; }); } }),
        el('button', 'Une autre enquête', { className: 'primary wide', onclick: () => { closeBook(); openMenu(); } })]);
    } });
    book(q.title, [el('h4', 'Ma conclusion'), el('p', 'Choisis les mots qui manquent.', { className: 'hint' }), text, note, check], { back: ['Revoir les indices', board] });
  }
  start();
}
function cut(names) {
  display(names, { bones: false, view: [0.02, 0.05, 1] });
  Object.assign(state.clip, { axis: 2, position: 0.6, tilt: 0.5, flip: false });
  refresh();
}

// ---- Laboratoire
export async function openLab() {
  await setMode('body');
  leaveModes();
  calm();
  const box = el('div', null, { id: 'lab-here' });
  book('Laboratoire de l’effort', [el('p', 'Change l’effort et regarde le cœur et les poumons s’adapter. Note tes mesures pour les comparer.'), box]);
  await startLab(box);
}
export const labState = () => LAB.now?.now || LYCEE.now;

// ---- Laboratoires du lycee : une scene a manipuler, des questions, l'essentiel a retenir
const BENCH = { reflexe: startReflex, glycemie: startGlucose, sarcomere: startSarcomere, effort: host => startLab(host, { output: true }) };
export async function openBench(id) {
  const lab = play().labs.find(l => l.id === id);
  await setMode('body');
  leaveModes();
  calm();
  showSheet(null);
  const host = el('div', null, { id: 'lab-here' }), quiz = el('div', null, { id: 'lab-quiz' }), solved = new Set();
  lab.questions.forEach((q, n) => {
    const why = el('p', '', { className: 'hint', role: 'status' });
    quiz.append(el('p', `${n + 1}. ${q.question}`, { className: 'question' }), choices([q.right, ...q.wrong], q.right, ok => {
      why.textContent = ok ? q.why : 'Reviens à l’expérience, puis réessaie.';
      if (!ok) return;
      solved.add(n);
      if (solved.size < lab.questions.length) return;
      const all = done(); all[lab.id] = Date.now(); write(KEY, all);
      const keep = el('ul'); keep.append(...lab.keep.map(k => el('li', k)));
      quiz.append(el('h4', 'À retenir'), keep);
    }), why);
  });
  book(lab.title, [el('p', lab.theme, { className: 'meta' }), el('p', lab.intro), host, el('h4', 'Exploiter les résultats'), quiz, el('p', CREDIT, { className: 'meta' })]);
  await BENCH[id](host);
}

// ---- Schemas a legender
function dropMarkers() { if (!markers) return; markers.box.remove(); markers = null; }
const SHOWS = { organes: {}, os: { solid: [2] }, muscles: { solid: [1, 2] }, cerveau: { solid: [5], bones: false, view: [-1, 0.15, 0.25] } };
export async function openSchema(id) {
  const schema = play().schemas.find(s => s.id === id), { viewer } = app;
  await setMode('body');
  leaveModes();
  calm();
  display(schema.names, SHOWS[schema.show]);
  const items = schema.names.map(name => ({ name: nameOf(find(name)), set: new Set(find(name).els), given: null }));
  const bank = shuffle(items.map(i => i.name)), box = el('div', null, { id: 'schema-marks' });
  document.body.append(box);
  let chosen = 0;
  items.forEach((item, n) => {
    item.mark = el('button', String(n + 1), { onclick: () => { chosen = n; draw(); } });
    item.mark.setAttribute('aria-label', `Repère ${n + 1}`);
    box.append(item.mark);
  });
  const mine = markers = { box, items, checked: false };
  // Un repere vise un point visible de la structure ; si elle est cachee derriere une autre, son centre.
  const settle = () => {
    if (markers !== mine) return;
    if (viewer.flight) return setTimeout(settle, 120);
    const frame = viewer.canvas.getBoundingClientRect();
    const hits = (item, point) => { const p = viewer.project(point), hit = viewer.pick(frame.left + p.x, frame.top + p.y); return hit && item.set.has(hit.index) ? hit.point.clone() : null; };
    for (const item of items) {
      const own = [...item.set].map(i => viewer.parts[i]).filter(Boolean).sort((a, b) => b.box.getSize(new THREE.Vector3()).length() - a.box.getSize(new THREE.Vector3()).length());
      item.point = null;
      // D'abord le milieu d'une piece, puis des points de sa surface.
      for (const part of own.slice(0, 6)) if ((item.point = hits(item, part.box.getCenter(new THREE.Vector3())))) break;
      for (const part of item.point ? [] : own.slice(0, 4)) {
        const { position } = part.mesh.geometry.attributes, every = Math.max(1, Math.floor(position.count / 40));
        for (let n = 0; n < position.count && !item.point; n += every) item.point = hits(item, new THREE.Vector3().fromBufferAttribute(position, n).applyMatrix4(part.mesh.matrixWorld));
        if (item.point) break;
      }
      item.behind = !item.point;
      item.point ||= own[0].box.getCenter(new THREE.Vector3());
    }
    follow();
  };
  function follow() {
    if (markers !== mine) return;
    const frame = viewer.canvas.getBoundingClientRect();
    for (const { point, mark, behind } of items) { if (!point) { mark.hidden = true; continue; } mark.classList.toggle('behind', !!behind); const p = viewer.project(point); mark.style.transform = `translate(${frame.left + p.x}px, ${frame.top + p.y}px) translate(-50%, -50%)`; mark.hidden = !p.front; }
  }
  mine.follow = follow;
  function draw() {
    const rows = el('ol', null, { className: 'slots' }), words = el('div', null, { className: 'chips' }), note = el('p', '', { className: 'hint', role: 'status' });
    items.forEach((item, n) => {
      const b = el('button', item.given || 'à compléter', { onclick: () => { chosen = n; draw(); } }), row = el('li');
      b.classList.toggle('on', n === chosen);
      item.mark.classList.toggle('on', n === chosen);
      for (const target of [b, item.mark]) { target.classList.toggle('right', mine.checked && item.given === item.name); target.classList.toggle('wrong', mine.checked && !!item.given && item.given !== item.name); }
      row.append(b); rows.append(row);
    });
    for (const word of bank) {
      const used = items.some(i => i.given === word);
      words.append(el('button', word, { disabled: used, onclick: () => {
        mine.checked = false;
        items[chosen].given = word;
        const free = items.findIndex(i => !i.given);
        if (free >= 0) chosen = free;
        draw();
      } }));
    }
    const full = items.every(i => i.given), good = items.filter(i => i.given === i.name).length;
    if (mine.checked) note.textContent = good === items.length ? 'Schéma complet, tout est juste.' : `${good} sur ${items.length}. Corrige les réponses en rouge.`;
    const check = el('button', 'Vérifier', { className: 'primary wide', disabled: !full, onclick: () => { mine.checked = true; if (items.every(i => i.given === i.name)) { const all = done(); all[`schema-${id}`] = Date.now(); write(KEY, all); } draw(); } });
    const again = el('button', 'Effacer les erreurs', { className: 'wide', hidden: !mine.checked || good === items.length, onclick: () => { for (const i of items) if (i.given !== i.name) i.given = null; chosen = Math.max(0, items.findIndex(i => !i.given)); mine.checked = false; draw(); } });
    book(`Légender : ${schema.title.toLowerCase()}`, [el('p', 'Choisis un repère, puis le nom qui lui va. Tu peux tourner le modèle. Un repère en pointillés vise une partie cachée derrière une autre.', { className: 'hint' }), rows, words, note, check, again]);
  }
  draw();
  settle();
}

// ---- Entrees : accueil du panneau, barre du bas (telephone) et menu
function group(title, buttons) { const box = el('div', null, { className: 'group' }); box.append(el('h2', title), ...buttons); return box; }
function entries(close = () => {}) {
  const past = done(), row = (name, detail, key, run) => { const b = el('button', null, { onclick: () => { close(); run(); } }); b.append(el('span', name), el('small', past[key] ? 'fait' : detail)); b.dataset.activity = key; b.classList.toggle('done', !!past[key]); return b; };
  return [
    ...(play().labs ? [group('Laboratoires', play().labs.map(l => row(l.title, `${l.questions.length} questions`, l.id, () => openBench(l.id))))] : [
      group('Enquêtes', play().inquiries.map(q => row(q.title, `${q.clues.length} indices`, q.id, () => openInquiry(q.id)))),
      group('Laboratoire', [row('L’effort : cœur et respiration', 'à manipuler', 'labo', openLab)])]),
    group('Schémas à légender', play().schemas.map(s => row(s.title, `${s.names.length} repères`, `schema-${s.id}`, () => openSchema(s.id)))),
  ];
}
function list() { $('teen').replaceChildren(...entries()); }
export function openMenu() {
  const dialog = el('dialog', null, { id: 'teen-menu' }), head = el('header');
  dialog.setAttribute('aria-label', 'Activités');
  head.append(el('h3', 'Activités'), el('button', 'Fermer', { onclick: () => dialog.close() }));
  dialog.append(head, ...entries(() => dialog.close()));
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
}

export function bindTeen(all) {
  concepts = all;
  document.body.classList.add('teen');
  const home = el('div', null, { id: 'teen' });
  $('level-now').before(home);
  document.body.append(el('aside', null, { id: 'cahier', className: 'panel', hidden: true }));
  $('cahier').setAttribute('aria-label', 'Cahier d’activité');
  const dock = $('btn-reset').cloneNode(true);
  dock.id = 'btn-activities';
  dock.title = 'Enquêtes, laboratoire, schémas';
  dock.querySelector('use').setAttribute('href', '#i-quiz');
  dock.querySelector('span').textContent = 'Activités';
  dock.disabled = false;
  dock.onclick = openMenu;
  $('dock').prepend(dock);
  app.viewer.onFrame.push(() => markers?.follow?.());
  app.viewer.controls.addEventListener('change', () => markers?.follow?.());
  list();
  addCommands(() => [
    ...(play().labs || []).map(l => ({ group: 'Laboratoire', title: l.title, run: () => openBench(l.id) })),
    ...(play().inquiries || []).map(q => ({ group: 'Enquête', title: q.title, run: () => openInquiry(q.id) })),
    ...(play().labs ? [] : [{ group: 'Laboratoire', title: 'Effort : cœur et respiration', run: openLab }]),
    ...play().schemas.map(s => ({ group: 'Schéma à légender', title: s.title, run: () => openSchema(s.id) })),
  ]);
}
