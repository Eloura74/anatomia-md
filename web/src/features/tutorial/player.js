// Tutoriel interactif : une bulle guide des gestes faits dans la vraie application, chapitre par chapitre.
// Il s'ouvre depuis l'accueil, l'aide et la palette ; chaque chapitre fait est garde sur l'appareil.
import { revealHome } from '../../body/home.js';
import { app } from '../../core/app.js';
import { female } from '../../body/sex.js';
import { $, el } from '../../core/dom.js';
import { read, write } from '../../core/store.js';
import { toast } from '../../core/toast.js';
import { reset } from '../../body/selection.js';
import { inStudio, setMode } from '../../body/modes.js';
import { quiz } from '../quiz.js';
import { stopPhysiology } from '../physiology/player.js';
import { canSpeak, hush, narrate, setSound, soundOn } from '../speech.js';
import { addCommands } from '../commands.js';
import { stopLens } from '../lens.js';
import { STEPS } from './steps.js';

const KEY = 'anatomia.tutoriel';
// Etapes sans objet sur le corps feminin, partiel : ni mouvements ni parcours.
const MALE_ONLY = new Set(['relations', 'mouvement', 'curseur', 'parcours']);
const chapters = () => app.meta.tutorial.map(c => ({ ...c, steps: c.steps.filter(s => !female || !MALE_ONLY.has(s.id)) }));
const all = () => chapters().flatMap((chapter, c) => chapter.steps.map((step, i) => ({ ...step, ...STEPS[step.id], chapter, c, i })));
export const finishedChapters = () => read(KEY, {}).chapitres || [];

let run = null;

// Ferme tout ce qu'une etape a pu ouvrir.
function tidy() {
  hush();
  quiz.stop();
  stopPhysiology();
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  for (const [panel, close] of [['slices', 'slices-close'], ['probe', 'probe-close'], ['lesson', 'lesson-close'], ['exam-editor', 'exam-close-editor']]) if (!$(panel).hidden) $(close)?.click();
  stopLens();
  $('prefs').hidden = true;
  $('btn-look').classList.remove('on');
  $('systems').classList.remove('open');
  $('info').classList.remove('open');
}

export async function startTutorial(chapter = 0) {
  if (app.viewer.loading) return toast('Encore un instant : le corps finit de se charger.');
  if (run) stop();
  const steps = all(), at = Math.max(0, steps.findIndex(s => s.c === chapter));
  run = { steps, at: -1, frame: 0 };
  document.body.classList.add('tutoring');
  $('tuto').hidden = false;
  tidy();
  await setMode('body');
  reset();
  await go(at);
  const mine = run;
  (function follow() {
    if (run !== mine) return;
    mine.frame = requestAnimationFrame(follow);
    place();
    check();
  })();
}

async function go(at) {
  const mine = run, previous = mine.steps[mine.at], step = mine.steps[at];
  mine.busy = true;
  previous?.after?.(mine.memo);
  if (previous && previous.c !== step.c && at > mine.at) remember(previous.chapter.id);
  // Chaque etape part d'un ecran connu ; dans un meme chapitre, le corps garde la selection.
  if (previous && !step.keep) tidy();
  if (!step.studio && inStudio()) await setMode('body');
  if (previous && previous.c !== step.c && !step.studio) reset();
  if (run !== mine) return;
  Object.assign(mine, { at, memo: {}, success: false, node: null });
  document.body.classList.toggle('tuto-top', !step.target);
  $('tuto-chapter').value = step.c;
  $('tuto-count').textContent = `${step.i + 1} sur ${step.chapter.steps.length}`;
  $('tuto-title').textContent = step.title;
  $('tuto-text').textContent = step.text;
  $('tuto-bar').style.width = `${(at + 1) / mine.steps.length * 100}%`;
  $('tuto-prev').disabled = at === 0;
  $('tuto-show').hidden = !step.show;
  $('tuto-state').textContent = step.done ? 'À vous d’essayer.' : '';
  $('tuto-next').textContent = at === mine.steps.length - 1 ? 'Terminer' : step.done ? 'Passer' : 'Suivant';
  await step.before?.(mine.memo);
  if (run !== mine || mine.at !== at) return;
  mine.node = step.target ? document.querySelector(step.target) : null;
  revealHome(mine.node);
  mine.node?.scrollIntoView({ block: 'nearest', inline: 'center' });
  mine.busy = false;
  if (soundOn() && canSpeak()) narrate([step.text]);
}

// Cible de l'etape, avec le panneau qu'elle a ouvert : la bulle ne doit pas le cacher.
function around(node) {
  const own = node.getBoundingClientRect(), panel = node.closest('#dock') && document.querySelector('.pop:not([hidden])')?.getBoundingClientRect();
  if (!panel?.width) return own;
  const left = Math.min(own.left, panel.left), top = Math.min(own.top, panel.top), right = Math.max(own.right, panel.right), bottom = Math.max(own.bottom, panel.bottom);
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

// La bulle suit sa cible, et passe dans la boite de dialogue ouverte : tout le reste de la page y est inerte.
function place() {
  const bubble = $('tuto'), ring = $('tuto-ring');
  const dialogs = document.querySelectorAll('dialog[open]'), host = dialogs[dialogs.length - 1] || document.body;
  if (bubble.parentNode !== host) host.append(ring, bubble);
  const box = host === document.body && run.node && around(run.node), W = window.innerWidth, H = window.innerHeight;
  const seen = !!box && box.width > 0 && box.bottom > 0 && box.top < H && box.right > 0 && box.left < W;
  ring.hidden = !seen;
  // Une fois le geste fait, la page s'eclaire pour montrer le resultat.
  ring.classList.toggle('clear', run.success);
  const w = bubble.offsetWidth, h = bubble.offsetHeight, gap = 16;
  let x = (W - w) / 2, y = host === document.body && !run.node ? H - h - (W < 860 ? 92 : 110) : H - h - 18;
  if (seen) {
    const top = Math.max(4, box.top - 6), left = Math.max(4, box.left - 6), right = Math.min(W - 4, box.right + 6), bottom = Math.min(H - 4, box.bottom + 6);
    Object.assign(ring.style, { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
    const middle = Math.min(H - h - 12, Math.max(12, (top + bottom) / 2 - h / 2));
    if (left - gap - w > 8) { x = left - gap - w; y = middle; }
    else if (right + gap + w < W - 8) { x = right + gap; y = middle; }
    else { x = Math.min(W - w - 8, Math.max(8, (left + right) / 2 - w / 2)); y = top > H - bottom ? Math.max(8, top - gap - h) : Math.min(H - h - 8, bottom + gap); }
  }
  bubble.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}

function check() {
  const mine = run, step = mine.steps[mine.at];
  if (mine.busy || mine.success || !step.done?.(mine.memo)) return;
  mine.success = true;
  $('tuto-state').textContent = '✓ C’est fait.';
  $('tuto').classList.remove('ok');
  void $('tuto').offsetWidth; // relance l'animation
  $('tuto').classList.add('ok');
  $('tuto-next').textContent = mine.at === mine.steps.length - 1 ? 'Terminer' : 'Suivant';
}

function remember(chapter) {
  const done = finishedChapters();
  if (!done.includes(chapter)) write(KEY, { vu: 1, chapitres: [...done, chapter] });
}

function stop() {
  if (!run) return;
  const { frame, memo, steps, at } = run;
  cancelAnimationFrame(frame);
  steps[at]?.after?.(memo);
  run = null;
  write(KEY, { ...read(KEY, {}), vu: 1 });
  tidy();
  document.body.append($('tuto-ring'), $('tuto'));
  document.body.classList.remove('tutoring');
  $('tuto').hidden = $('tuto-ring').hidden = true;
}
async function quit() {
  stop();
  if (inStudio()) await setMode('body');
  reset();
}

function next() {
  if (run.busy) return;
  if (run.at < run.steps.length - 1) return go(run.at + 1);
  remember(run.steps[run.at].chapter.id);
  quit();
  toast('Tutoriel terminé. Il se relance depuis l’accueil ou l’aide.');
}

export function bindTutorial() {
  $('tuto-chapter').replaceChildren(...chapters().map((c, i) => el('option', c.title, { value: i })));
  $('tuto-chapter').onchange = e => { const c = Number(e.target.value); go(run.steps.findIndex(s => s.c === c)); };
  $('tuto-prev').onclick = () => { if (!run.busy) go(run.at - 1); };
  $('tuto-next').onclick = next;
  $('tuto-show').onclick = () => { if (!run.busy) run.steps[run.at].show(run.memo); };
  $('tuto-quit').onclick = quit;
  const sound = () => { $('tuto-sound').textContent = soundOn() ? 'Voix activée' : 'Voix coupée'; $('tuto-sound').setAttribute('aria-pressed', String(soundOn())); };
  $('tuto-sound').onclick = () => { setSound(!soundOn()); sound(); if (soundOn()) narrate([run.steps[run.at].text]); };
  sound();
  for (const b of document.querySelectorAll('[data-tutorial]')) b.onclick = () => { b.closest('dialog')?.close(); startTutorial(); };
  addCommands(() => [
    { group: 'Aide', title: 'Tutoriel interactif', keywords: 'visite application decouvrir aide demarrage', run: () => startTutorial() },
    ...chapters().map((c, i) => ({ group: 'Aide', title: `Tutoriel : ${c.title}`, keywords: 'tutoriel', run: () => startTutorial(i) })),
  ]);
}
