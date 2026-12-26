// Preparer un examen : le professeur regle la vue, choisit une structure, ajoute la question.
import { app, state } from '../../core/app.js';
import { $, el } from '../../core/dom.js';
import { read, write } from '../../core/store.js';
import { toast } from '../../core/toast.js';
import { label } from '../../core/text.js';
import { female } from '../../body/sex.js';
import { refresh } from '../../body/visibility.js';
import { closePopovers, inStudio } from '../../body/modes.js';
import { currentView, restoreView } from '../view-link.js';
import { addCommands } from '../commands.js';
import { sliceState, showSlice } from '../slices/panel.js';
import { bodyChoices } from '../classe/choices.js';
import { TYPES, LIMITS, cleanExam, createExam, finds, sliced, typed, solution } from '../../../../shared/exam.mjs';
import { openExam, closeExam } from './take.js';
import { downloadResults, savedResults, forgetResults } from './results.js';

const KEY = 'anatomia.exams';
let exams = [], active = 0;
// Renseigne par la classe en direct quand cet ordinateur la fait tourner.
export const classroom = { launch: null };

const exam = () => exams[active];
const save = () => { if (!write(KEY, exams)) toast('Ce navigateur ne garde pas les examens.'); };
const blank = () => ({ title: `Examen ${exams.length + 1}`, minutes: 0, female, questions: [] });

// La vue actuelle, sans la structure choisie : la question ne doit pas la designer d'avance.
function view() {
  const now = currentView();
  if (!now || now.m !== 'c') return null;
  const hidden = state.hidden.size ? [...state.hidden].join('.') : '';
  // Ouverture de l'image du professeur : un ecran plus etroit reculera la camera pour montrer autant.
  const { fov, aspect } = app.viewer.camera;
  const lens = [Math.tan(fov * Math.PI / 360), aspect].map(n => Math.round(n * 1000) / 1000).join(',');
  return { m: 'c', f: now.f, l: now.l, x: now.x, cl: now.cl, cam: now.cam, lens, h: hidden };
}

function ready(needsStructure) {
  if (inStudio()) return toast('Les questions portent sur le corps entier : quittez l’atelier des organes.');
  if (app.viewer.loading) return toast('Encore un instant : le modèle finit de charger.');
  if (exam().questions.length && exam().female !== female) return toast(`Cet examen porte sur le corps ${exam().female ? 'féminin' : 'masculin'}.`);
  if (exam().questions.length >= LIMITS.questions) return toast(`Un examen compte ${LIMITS.questions} questions au plus.`);
  if (!needsStructure) return true;
  if (!state.concept || state.concept.id === 'sélection') return toast('Choisissez d’abord une structure : cliquez-la ou cherchez son nom.');
  return true;
}

// Une structure masquee par ce qui la recouvre ne pourrait pas etre cliquee par l'eleve.
function reachable(els) {
  const { selection, context, reveal, isolated } = state;
  Object.assign(state, { selection: new Set(), context: false, reveal: false, isolated: null });
  refresh();
  const found = els.some(i => app.viewer.exposed(i, 40));
  Object.assign(state, { selection, context, reveal, isolated });
  refresh();
  return found;
}

let insisted = '';
function add(type) {
  if (ready(true) !== true) return;
  const concept = state.concept, target = label(concept);
  const q = { type, points: 1, target, els: [...concept.els], view: view() };
  if (sliced(type)) {
    const slice = sliceState();
    if (!slice) return toast('Ouvrez l’atlas de coupes (« Tranches ») et réglez le niveau.');
    q.plane = slice.plane;
    q.level = slice.level;
    q.els = q.els.filter(i => slice.parts.includes(i));
    if (!q.els.length) return toast(`« ${target} » n’apparaît pas sur cette coupe : changez de niveau.`);
  } else if (type === 'find3d' && insisted !== concept.en && !reachable(concept.els)) {
    insisted = concept.en;
    return toast('Cette structure semble cachée avec ces réglages : masquez les couches devant. Cliquez à nouveau pour l’ajouter quand même.');
  }
  insisted = '';
  if (finds(type)) q.prompt = sliced(type) ? `Sur la coupe, touchez : ${target}` : `Sur le modèle, touchez : ${target}`;
  else {
    q.prompt = sliced(type) ? 'Nommez la structure mise en évidence sur la coupe.' : 'Nommez la structure mise en évidence.';
    q.mode = $('exam-mode').value;
    if (q.mode === 'typed') q.accept = [target];
    else {
      const set = bodyChoices(concept);
      if (!set) return toast('Pas assez de propositions pour cette structure : choisissez « les élèves écrivent le nom ».');
      Object.assign(q, set);
    }
  }
  push(q);
}

function addFree(e) {
  e.preventDefault();
  if (ready(false) !== true) return;
  const inputs = [...$('exam-free').querySelectorAll('input[type="text"]')], radios = [...$('exam-free').querySelectorAll('input[type="radio"]')];
  const filled = inputs.map((input, i) => [input.value.trim(), radios[i].checked]).filter(([v]) => v);
  const prompt = $('exam-free-text').value.trim(), correct = filled.findIndex(([, checked]) => checked);
  if (!prompt || filled.length < 2 || correct < 0) return toast('Il faut une question, deux réponses au moins et la bonne cochée.');
  const q = { type: 'qcm', prompt, points: 1, choices: filled.map(([v]) => v), correct };
  if ($('exam-free-view').checked) q.view = view();
  push(q);
  $('exam-free').reset();
}

// Questions venues d'un cours : un nouvel examen, a relire avant de le faire passer.
export function importQuestions(title, questions) {
  const clean = cleanExam({ title, minutes: 0, female, questions });
  if (!clean?.questions.length) return toast('Ces questions n’ont pas pu être reprises.');
  exams.push(clean); active = exams.length - 1;
  save();
  openEditor();
  toast(`${clean.questions.length} question${clean.questions.length > 1 ? 's' : ''} reprise${clean.questions.length > 1 ? 's' : ''}.`);
}
function push(q) {
  if (!exam().questions.length) exam().female = female;
  exam().questions.push(q);
  save();
  render();
  $('exam-questions').lastElementChild?.scrollIntoView({ block: 'nearest' });
}

async function look(q) {
  if (!q.view) return toast('Cette question n’a pas de vue associée.');
  await restoreView(q.view);
  state.selection = new Set(q.els || []);
  state.context = q.type === 'name3d';
  refresh();
  if (sliced(q.type)) await showSlice({ plane: q.plane, level: q.level });
}

// Modifiable sur place ; une case videe garde l'ancienne valeur, pour ne pas invalider la question.
function field(tag, value, keep, props = {}) {
  return el(tag, null, { value, oninput: e => { const next = e.target.value.trim(); if (next) { keep(next); save(); } }, ...props });
}
const labelled = (node, name) => { node.setAttribute('aria-label', name); return node; };

function answerEditor(q, n) {
  if (finds(q.type)) return el('p', `Réponse : ${q.target}`, { className: 'hint' });
  if (typed(q)) {
    const more = field('input', q.accept.join(', '), v => { q.accept = v.split(',').map(a => a.trim()).filter(Boolean).slice(0, 8); }, { maxLength: 300 });
    const box = el('label', 'Réponses acceptées, séparées par des virgules', { className: 'hint' });
    box.append(labelled(more, `Réponses acceptées, question ${n}`));
    return box;
  }
  const box = el('div', null, { className: 'exam-choices' });
  box.append(...q.choices.map((choice, i) => {
    const radio = el('input', null, { type: 'radio', name: `exam-correct-${n}`, checked: q.correct === i, onchange: () => { q.correct = i; save(); } });
    const row = el('div', null);
    row.append(labelled(radio, `Question ${n}, réponse ${i + 1} juste`), labelled(field('input', choice, v => { q.choices[i] = v; }, { maxLength: LIMITS.choice }), `Question ${n}, réponse ${i + 1}`));
    return row;
  }));
  return box;
}

function render() {
  const current = exam(), questions = current.questions;
  $('exam-pick').replaceChildren(...exams.map((e, i) => el('option', e.title, { value: i, selected: i === active })));
  $('exam-title').value = current.title;
  $('exam-minutes').value = current.minutes || '';
  $('exam-questions').replaceChildren(...questions.map((q, i) => {
    const n = i + 1;
    const move = to => () => { questions.splice(to, 0, ...questions.splice(i, 1)); save(); render(); };
    const tool = (text, hint, run, disabled) => labelled(el('button', text, { title: hint, disabled, onclick: run }), `${hint} (question ${n})`);
    const points = field('input', q.points, v => { q.points = Math.min(10, Math.max(1, Math.round(Number(v)) || 1)); }, { type: 'number', min: 1, max: 10, className: 'exam-points' });
    const head = el('div', null, { className: 'exam-head' });
    head.append(el('b', `${n}. ${TYPES[q.type]}`), labelled(points, `Points, question ${n}`), el('span', 'pt'));
    const tools = el('div', null, { className: 'row' });
    tools.append(tool('Voir', 'Afficher la vue', () => look(q), !q.view), tool('▲', 'Monter', move(i - 1), i === 0),
      tool('▼', 'Descendre', move(i + 1), i === questions.length - 1), tool('×', 'Supprimer', () => { questions.splice(i, 1); save(); render(); }));
    const row = el('li', null);
    row.append(head, labelled(field('textarea', q.prompt, v => { q.prompt = v; }, { rows: 2, maxLength: LIMITS.prompt }), `Énoncé, question ${n}`), answerEditor(q, n), tools);
    return row;
  }));
  const points = questions.reduce((s, q) => s + q.points, 0);
  $('exam-summary').textContent = questions.length
    ? `${questions.length} question${questions.length > 1 ? 's' : ''}, ${points} point${points > 1 ? 's' : ''}, corps ${current.female ? 'féminin' : 'masculin'}.`
    : 'Réglez la vue, choisissez une structure, puis ajoutez une question.';
  for (const id of ['exam-try', 'exam-export', 'exam-launch']) $(id).disabled = !questions.length;
  $('exam-launch').disabled ||= !classroom.launch;
  $('exam-launch-hint').hidden = !!classroom.launch;
  renderSaved();
}

function renderSaved() {
  const saved = savedResults();
  $('exam-saved').hidden = !saved;
  if (saved) $('exam-saved-about').textContent = `Dernières notes reçues : ${saved.title}, ${saved.students.length} copie(s), ${new Date(saved.at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}.`;
}

export function openEditor() {
  if (!exams.length) exams = [blank()];
  closePopovers();
  $('lesson').hidden = true;
  $('exam-editor').hidden = false;
  document.body.classList.add('composing');
  render();
}
function closeEditor() {
  $('exam-editor').hidden = true;
  document.body.classList.remove('composing');
}

// L'essai suit exactement le chemin de l'eleve, avec la seance tenue sur cet appareil.
function tryIt() {
  if (exam().female !== female) return toast(`Affichez d’abord le corps ${exam().female ? 'féminin' : 'masculin'}.`);
  const session = createExam(exam());
  if (!session) return toast('Cet examen n’a aucune question complète.');
  const id = 'essaiprofesseur';
  closeEditor();
  openExam({
    seed: id, view: () => session.studentView(id),
    send: async message => {
      if (message.join !== undefined) return session.join(id, message.join);
      if (message.submit) { const done = session.submit(id); session.release(); return done; }
      if (message.away) return session.away(id);
      return session.answer(id, message.q, message.answer);
    },
    quit: () => { closeExam(); openEditor(); },
  });
}

function exportFile() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(exam(), null, 2)], { type: 'application/json' }));
  el('a', null, { href: url, download: `examen-${exam().title.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast('Ce fichier contient les réponses : gardez-le pour vous.');
}

function receive(data) {
  const clean = cleanExam(data);
  if (!clean?.questions.length) return toast('Ce fichier ne contient aucun examen lisible.');
  if (exam().questions.length) { exams.push(clean); active = exams.length - 1; } else exams[active] = clean;
  save();
  render();
  toast(`Examen « ${clean.title} » importé.`);
}

export function bindEditor() {
  exams = (read(KEY, []) || []).map(cleanExam).filter(Boolean);
  $('open-exam').onclick = openEditor;
  $('classe-exam-open').onclick = openEditor;
  $('exam-close-editor').onclick = closeEditor;
  $('exam-pick').onchange = e => { active = Number(e.target.value); render(); };
  $('exam-title').oninput = e => { exam().title = e.target.value.slice(0, LIMITS.title); save(); $('exam-pick').options[active].textContent = exam().title; };
  $('exam-minutes').oninput = e => { exam().minutes = Math.min(LIMITS.minutes, Math.max(0, Math.round(Number(e.target.value)) || 0)); save(); };
  $('exam-new').onclick = () => { exams.push(blank()); active = exams.length - 1; save(); render(); };
  $('exam-delete').onclick = e => {
    const button = e.currentTarget;
    if (!button.dataset.sure) {
      button.dataset.sure = '1';
      button.textContent = 'Confirmer';
      setTimeout(() => { button.dataset.sure = ''; button.textContent = 'Supprimer'; }, 3000);
      return;
    }
    button.dataset.sure = '';
    button.textContent = 'Supprimer';
    exams.splice(active, 1);
    if (!exams.length) exams = [blank()];
    active = 0;
    save();
    render();
  };
  for (const button of document.querySelectorAll('[data-add]')) button.onclick = () => add(button.dataset.add);
  $('exam-free').onsubmit = addFree;
  $('exam-try').onclick = tryIt;
  $('exam-launch').onclick = async () => { if (await classroom.launch?.(cleanExam(exam()))) closeEditor(); };
  $('exam-export').onclick = exportFile;
  $('exam-import').onclick = () => $('exam-file').click();
  $('exam-file').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 400_000) return toast('Fichier trop volumineux pour un examen.');
    try { receive(JSON.parse(await file.text())); } catch { toast('Ce fichier n’est pas un examen.'); }
  };
  $('exam-saved-csv').onclick = () => { const saved = savedResults(); if (saved) downloadResults(saved); };
  $('exam-saved-forget').onclick = () => { forgetResults(); renderSaved(); };
  // Le cours et l'examen occupent la meme place.
  $('btn-lessons').addEventListener('click', () => { $('exam-editor').hidden = true; });
  addCommands(() => [{ group: 'Cours', title: 'Examens : préparer et noter', keywords: 'controle evaluation notes eleves qcm', run: openEditor }]);
}
