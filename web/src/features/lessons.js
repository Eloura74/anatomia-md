// Cours : une suite de vues commentees. L'enseignant compose, presente, partage par lien ou fichier.
import { $, el } from '../core/dom.js';
import { read, write } from '../core/store.js';
import { toast } from '../core/toast.js';
import { closePopovers, leaveModes, inStudio } from '../body/modes.js';
import { addCommands } from './commands.js';
import { currentView, restoreView } from './view-link.js';
import { showShare } from './share.js';
import { asked, packLesson, unpackLesson, cleanLesson } from './lesson-format.js';
import { app, state } from '../core/app.js';
import { label } from '../core/text.js';
import { conceptByName } from '../body/concepts.js';
import { clearNotes, drawNotes } from './physiology/guide.js';
import { animations, playFrom, stopPhysiology, togglePlay } from './physiology/player.js';
import { importQuestions } from './exam/editor.js';

const KEY = 'anatomia.lessons';
let lessons = [], active = 0, step = -1, open = -1, pinned = [];

const lesson = () => lessons[active];
const save = () => { if (!write(KEY, lessons)) toast('Ce navigateur ne garde pas les cours.'); };
const blank = () => ({ title: `Cours ${lessons.length + 1}`, steps: [] });

function viewName() {
  const studio = inStudio();
  const picked = !$('picked').hidden && $('picked-name').textContent;
  if (studio) return [$('studio-title').textContent, picked].filter(Boolean).join(' : ');
  return !$('sheet').hidden ? $('name').textContent : `Étape ${lesson().steps.length + 1}`;
}

function render() {
  const current = lesson();
  $('lesson-pick').replaceChildren(...lessons.map((l, i) => el('option', l.title, { value: i, selected: i === active })));
  $('lesson-title').value = current.title;
  $('lesson-steps').replaceChildren(...current.steps.map((s, i) => {
    const title = el('input', null, { value: s.title, maxLength: 120, oninput: e => { s.title = e.target.value; save(); } });
    title.setAttribute('aria-label', `Titre de l’étape ${i + 1}`);
    const text = el('textarea', null, { value: s.text, maxLength: 1200, rows: 2, placeholder: 'Ce que vous voulez dire…', oninput: e => { s.text = e.target.value; save(); } });
    text.setAttribute('aria-label', `Commentaire de l’étape ${i + 1}`);
    const tool = (name, hint, run, disabled) => {
      const b = el('button', name, { title: hint, disabled, onclick: run });
      b.setAttribute('aria-label', `${hint} (étape ${i + 1})`);
      return b;
    };
    const move = to => () => { current.steps.splice(to, 0, ...current.steps.splice(i, 1)); save(); render(); };
    const row = el('li', null);
    row.append(el('b', String(i + 1)), title, text, enrich(s, i), el('div', null, { className: 'row' }));
    row.lastChild.append(
      tool('Voir', 'Afficher cette étape', () => showStep(s)),
      tool('Reprendre', 'Remplacer par la vue actuelle', () => { const view = currentView(); if (view) { s.view = view; save(); toast('Vue mise à jour.'); } }),
      tool('▲', 'Monter', move(i - 1), i === 0), tool('▼', 'Descendre', move(i + 1), i === current.steps.length - 1),
      tool('×', 'Supprimer', () => { current.steps.splice(i, 1); save(); render(); }));
    return row;
  }));
  $('lesson-empty').hidden = current.steps.length > 0;
  for (const id of ['lesson-present', 'lesson-share', 'lesson-export']) $(id).disabled = !current.steps.length;
}

// ---- Animation, annotations et question d'une etape
function enrich(s, i) {
  const box = el('details', null, { className: 'lesson-more', open: open === i, ontoggle: e => { if (e.target.open) open = i; else if (open === i) open = -1; } });
  const kept = [s.anim && 'animation', s.notes?.length && `${s.notes.length} annotation${s.notes.length > 1 ? 's' : ''}`, asked(s) && 'question'].filter(Boolean);
  box.append(el('summary', kept.length ? `Avec ${kept.join(', ')}` : 'Animation, annotations, question'));
  // Animation
  const pick = el('select', null, { onchange: e => { if (e.target.value) s.anim = { id: e.target.value, at: 0 }; else delete s.anim; save(); render(); } });
  pick.setAttribute('aria-label', `Animation de l’étape ${i + 1}`);
  pick.append(el('option', 'Aucune animation', { value: '' }), ...animations().map(a => el('option', a.title, { value: a.id, selected: s.anim?.id === a.id })));
  box.append(pick);
  if (s.anim) {
    const from = el('input', null, { type: 'range', min: 0, max: 100, value: Math.round(s.anim.at * 100), onchange: e => { s.anim.at = Number(e.target.value) / 100; save(); showStep(s); } }), wrap = el('label', 'Commencer à cet instant', { className: 'hint' });
    wrap.append(from); box.append(wrap);
  }
  // Annotations, attachees a une structure du corps
  for (const note of s.notes || []) {
    const line = el('div', null, { className: 'lesson-note' }), input = el('input', null, { value: note.text, maxLength: 120, oninput: e => { note.text = e.target.value; save(); pin(s); } }), concept = conceptByName.get(note.n);
    input.setAttribute('aria-label', `Annotation sur ${concept ? label(concept) : note.n}`);
    input.title = concept ? label(concept) : note.n;
    line.append(input, el('button', '×', { title: 'Retirer cette annotation', onclick: () => { s.notes = s.notes.filter(n => n !== note); save(); render(); pin(s); } }));
    box.append(line);
  }
  box.append(el('button', 'Annoter la structure choisie', { className: 'wide', onclick: () => {
    if (inStudio()) return toast('Les annotations se placent sur le corps entier.');
    if (!state.concept || !conceptByName.has(state.concept.en)) return toast('Choisissez d’abord une structure : cliquez-la ou cherchez son nom.');
    if ((s.notes ||= []).length >= 8) return toast('Huit annotations au plus par étape.');
    s.notes.push({ n: state.concept.en, text: label(state.concept) }); save(); render(); pin(s);
  } }));
  // Question
  s.ask ||= { q: '', options: ['', '', '', ''], right: 0 };
  while (s.ask.options.length < 4) s.ask.options.push('');
  const question = el('input', null, { value: s.ask.q, maxLength: 300, placeholder: 'Question à poser (facultatif)', oninput: e => { s.ask.q = e.target.value; save(); } });
  question.setAttribute('aria-label', `Question de l’étape ${i + 1}`);
  box.append(question, ...s.ask.options.map((value, k) => {
    const line = el('div', null, { className: 'lesson-note' }), radio = el('input', null, { type: 'radio', name: `lesson-right-${i}`, checked: s.ask.right === k, onchange: () => { s.ask.right = k; save(); } }), input = el('input', null, { value, maxLength: 80, placeholder: k < 2 ? `Réponse ${k + 1}` : `Réponse ${k + 1} (facultative)`, oninput: e => { s.ask.options[k] = e.target.value; save(); } });
    radio.setAttribute('aria-label', `Réponse ${k + 1} juste`); input.setAttribute('aria-label', `Réponse ${k + 1}`);
    line.append(radio, input);
    return line;
  }));
  return box;
}
// Etiquettes de l'etape, posees au centre des structures.
function pin(s) {
  pinned = (s?.notes || []).flatMap(({ n, text }) => {
    const concept = conceptByName.get(n), items = concept?.els.map(i => app.viewer.parts[i]).filter(Boolean) || [];
    if (!items.length || !text) return [];
    const box = items.reduce((b, item) => b.union(item.box), items[0].box.clone());
    return [{ from: -1, to: 9, text, at: box.getCenter(app.viewer.camera.position.clone()) }];
  });
  if (!pinned.length) clearNotes();
  app.viewer.invalidate();
}
async function showStep(s) {
  stopPhysiology();
  await restoreView(s.view, { smooth: true });
  if (s.anim) await playFrom(s.anim.id, s.anim.at);
  pin(s);
}

export function openLessons() {
  if (!lessons.length) lessons = [blank()];
  closePopovers();
  $('lesson').hidden = false;
  document.body.classList.add('composing');
  render();
}
function closeLessons() {
  $('lesson').hidden = true;
  document.body.classList.remove('composing');
  if (step < 0) pin(null);
}

function add() {
  const view = currentView();
  if (!view) return toast('Encore un instant : la vue se charge.');
  if (lesson().steps.length >= 60) return toast('Un cours compte 60 étapes au plus.');
  lesson().steps.push({ title: viewName(), text: '', view });
  save();
  render();
  $('lesson-steps').lastElementChild?.scrollIntoView({ block: 'nearest' });
}

// ---- Presentation
async function present(n) {
  const steps = lesson().steps;
  step = Math.max(0, Math.min(steps.length - 1, n));
  const s = steps[step];
  document.body.classList.add('lecturing');
  $('lecture').hidden = false;
  $('lecture-count').textContent = `${lesson().title} · ${step + 1} sur ${steps.length}`;
  $('lecture-title').textContent = s.title;
  $('lecture-text').textContent = s.text;
  $('lecture-prev').disabled = step === 0;
  $('lecture-next').textContent = step === steps.length - 1 ? 'Terminer' : 'Suivant';
  $('lecture-bar').style.width = `${(step + 1) / steps.length * 100}%`;
  $('lecture-play').hidden = !s.anim;
  $('lecture-play').textContent = 'Pause';
  poll(asked(s));
  await showStep(s);
}
// La question s'affiche sous le commentaire ; un clic montre la bonne reponse. Rien n'est enregistre.
function poll(ask) {
  $('lecture-ask').hidden = !ask;
  if (!ask) return;
  const buttons = ask.options.map((option, k) => el('button', option, { onclick: e => { buttons[ask.right].classList.add('right'); if (k !== ask.right) e.currentTarget.classList.add('wrong'); for (const b of buttons) b.disabled = true; } })), row = el('div', null, { className: 'row' });
  row.append(...buttons);
  $('lecture-ask').replaceChildren(el('p', ask.q), row);
}
function start() {
  leaveModes();
  closeLessons();
  present(0);
}
function quit() {
  step = -1;
  stopPhysiology(); pin(null);
  if (document.fullscreenElement) document.exitFullscreen();
  document.body.classList.remove('lecturing');
  $('lecture').hidden = true;
  openLessons();
}
const forward = () => (step >= lesson().steps.length - 1 ? quit() : present(step + 1));

// ---- Echanges
function receive(data) {
  const clean = cleanLesson(data);
  if (!clean) return toast('Ce cours est illisible.');
  if (!lessons.length || lesson().steps.length) { lessons.push(clean); active = lessons.length - 1; }
  else lessons[active] = clean;
  save();
  openLessons();
  toast(`Cours « ${clean.title} » ajouté.`);
}
export async function receiveLink(code) {
  try { receive(await unpackLesson(code)); } catch { toast('Ce lien de cours est illisible.'); }
}

function exportFile() {
  const blob = new Blob([JSON.stringify(lesson(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  el('a', null, { href: url, download: `cours-${lesson().title.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function bindLessons() {
  lessons = (read(KEY, []) || []).map(cleanLesson).filter(Boolean);
  $('btn-lessons').onclick = () => ($('lesson').hidden ? openLessons() : closeLessons());
  $('lesson-close').onclick = closeLessons;
  $('lesson-add').onclick = add;
  $('lesson-pick').onchange = e => { active = Number(e.target.value); render(); };
  $('lesson-title').oninput = e => { lesson().title = e.target.value.slice(0, 120); save(); $('lesson-pick').options[active].textContent = lesson().title; };
  $('lesson-new').onclick = () => { lessons.push(blank()); active = lessons.length - 1; save(); render(); };
  $('lesson-delete').onclick = e => {
    const button = e.currentTarget;
    if (button.dataset.sure !== '1') {
      button.dataset.sure = '1';
      button.textContent = 'Confirmer';
      setTimeout(() => { button.dataset.sure = ''; button.textContent = 'Supprimer'; }, 3000);
      return;
    }
    button.dataset.sure = '';
    button.textContent = 'Supprimer';
    lessons.splice(active, 1);
    if (!lessons.length) lessons = [blank()];
    active = 0;
    save();
    render();
  };
  app.viewer.onFrame.push(() => { if (pinned.length && !inStudio()) drawNotes(app.viewer, pinned, 0); });
  $('lecture-play').onclick = () => { $('lecture-play').textContent = togglePlay() ? 'Pause' : 'Lecture'; };
  $('lecture-full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => toast('Le plein écran est refusé ici.')));
  $('lesson-exam').onclick = () => {
    const list = lesson().steps.flatMap(s => { const ask = asked(s); return ask ? [{ type: 'qcm', prompt: ask.q, points: 1, choices: ask.options, correct: ask.right, ...(s.view.m === 'c' ? { view: s.view } : {}) }] : []; });
    if (!list.length) return toast('Aucune question complète dans ce cours.');
    closeLessons();
    importQuestions(lesson().title, list);
  };
  $('lesson-present').onclick = start;
  $('lesson-share').onclick = async () => {
    const code = await packLesson(lesson());
    showShare({ m: 's', d: code }, toast, 'Ce lien ouvre tout le cours : vues et commentaires.');
  };
  $('lesson-export').onclick = exportFile;
  $('lesson-import').onclick = () => $('lesson-file').click();
  $('lesson-file').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 400_000) return toast('Fichier trop volumineux pour un cours.');
    try { receive(JSON.parse(await file.text())); } catch { toast('Ce fichier n’est pas un cours.'); }
  };
  $('lecture-prev').onclick = () => present(step - 1);
  $('lecture-next').onclick = forward;
  $('lecture-quit').onclick = quit;
  window.addEventListener('keydown', e => {
    if (step < 0 || document.querySelector('dialog[open]')) return;
    if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); forward(); }
    else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); present(step - 1); }
    else if (e.key === 'Escape') { e.preventDefault(); quit(); }
    else return;
    e.stopImmediatePropagation();
  }, true);
  addCommands(() => [
    { group: 'Cours', title: 'Mes cours : composer et présenter', keywords: 'sequence lecon presentation', run: openLessons },
  ]);
}
