// Cours : une suite de vues commentees. L'enseignant compose, presente, partage par lien ou fichier.
import { $, el } from '../core/dom.js';
import { read, write } from '../core/store.js';
import { toast } from '../core/toast.js';
import { closePopovers, leaveModes, inStudio } from '../body/modes.js';
import { addCommands } from './commands.js';
import { currentView, restoreView } from './view-link.js';
import { showShare } from './share.js';
import { packLesson, unpackLesson, cleanLesson } from './lesson-format.js';

const KEY = 'anatomia.lessons';
let lessons = [], active = 0, step = -1;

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
    row.append(el('b', String(i + 1)), title, text, el('div', null, { className: 'row' }));
    row.lastChild.append(
      tool('Voir', 'Afficher cette vue', () => restoreView(s.view, { smooth: true })),
      tool('Reprendre', 'Remplacer par la vue actuelle', () => { const view = currentView(); if (view) { s.view = view; save(); toast('Vue mise à jour.'); } }),
      tool('▲', 'Monter', move(i - 1), i === 0), tool('▼', 'Descendre', move(i + 1), i === current.steps.length - 1),
      tool('×', 'Supprimer', () => { current.steps.splice(i, 1); save(); render(); }));
    return row;
  }));
  $('lesson-empty').hidden = current.steps.length > 0;
  for (const id of ['lesson-present', 'lesson-share', 'lesson-export']) $(id).disabled = !current.steps.length;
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
  await restoreView(s.view, { smooth: true });
}
function start() {
  leaveModes();
  closeLessons();
  present(0);
}
function quit() {
  step = -1;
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
