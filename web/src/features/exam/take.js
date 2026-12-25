// Passage d'un examen : ce que voit l'eleve. Sert en classe et pour l'essai par le professeur.
import { app, state } from '../../core/app.js';
import { $, el } from '../../core/dom.js';
import { toast } from '../../core/toast.js';
import { label } from '../../core/text.js';
import { female, switchBody } from '../../body/sex.js';
import { refresh } from '../../body/visibility.js';
import { leaveModes } from '../../body/modes.js';
import { reset } from '../../body/selection.js';
import { restoreView } from '../view-link.js';
import { fitted } from '../classe/common.js';
import { examSlice, markSlice, endExamSlice } from '../slices/panel.js';
import { closeProbe } from '../probe/panel.js';
import { TYPES, finds, sliced, typed } from '../../../../shared/exam.mjs';
import { examMode } from './mode.js';

const LETTERS = 'ABCDEF';
const clock = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
// Chaque eleve voit les questions dans son ordre, toujours le meme pour lui.
const rank = text => [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
const shuffled = (n, seed) => Array.from({ length: n }, (_, i) => i).sort((a, b) => rank(`${seed}:${a}`) - rank(`${seed}:${b}`));

let current = null; // l'examen ouvert sur cet appareil
export const taking = () => !!current;

// send(message) repond vrai si la reponse est prise ; view() relit l'etat (essai local seulement) ; seed : identifiant.
export function openExam({ send, view, seed, quit }) {
  closeExam(true);
  let data = null, k = 0, screen = '', scene = 0, deadline = 0, leaving = false;
  const panel = $('exam-take'), body = $('take-body');

  leaveModes();
  closeProbe();
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  examMode.active = true;
  document.body.classList.add('examining');
  panel.hidden = false;
  $('take-quit').hidden = !quit;
  $('take-quit').onclick = () => { closeExam(); quit?.(); };
  window.dispatchEvent(new Event('resize'));

  const order = () => shuffled(data.count, seed);
  const question = () => data.questions[order()[k]];
  const answerOf = () => data.me.answers[order()[k]];
  const running = () => data?.me && data.open && !data.me.submitted;

  async function put(message) {
    const ok = await send(message);
    if (!ok) toast('La réponse n’a pas été enregistrée. Vérifiez la connexion.');
    if (view) update(view());
    return ok;
  }
  function answer(value) {
    if (!running()) return;
    const index = order()[k];
    if (value.text === '') delete data.me.answers[index];
    else data.me.answers[index] = value;
    indicators();
    put({ q: index, answer: value });
  }

  // ---- La vue 3D ou la coupe de la question.
  function mark(els, context) {
    state.selection = new Set(els);
    state.context = context && els.length > 0;
    state.reveal = false;
    refresh();
  }
  function paint(q, value, targets) {
    const els = targets || (finds(q.type) ? (value ? [value.part] : []) : q.els);
    if (sliced(q.type)) markSlice(els);
    else mark(els, !finds(q.type) || !!targets);
  }
  async function stage(q, targets) {
    const turn = ++scene;
    examMode.pick = null;
    if (!q.view) { endExamSlice(); mark([], false); return; }
    await restoreView({ ...q.view, s: '', iso: '', r: '' });
    if (turn !== scene || !current) return;
    const { camera } = app.viewer;
    const pose = q.view.lens && fitted(q.view.cam, q.view.lens.split(',').map(Number), [Math.tan(camera.fov * Math.PI / 360), camera.aspect]);
    if (pose) setTimeout(() => { if (turn === scene && current) app.viewer.flyToPose(pose.slice(0, 3), pose.slice(3), 0); }, 120);
    const value = targets ? null : answerOf();
    const pick = index => {
      if (!running()) return;
      const next = { part: index, name: label(app.meta.parts[index]) };
      paint(q, next);
      answer(next);
    };
    if (sliced(q.type)) examSlice({ plane: q.plane, level: q.level, onPick: q.type === 'findslice' && !targets ? pick : null });
    else endExamSlice();
    if (q.type === 'find3d' && !targets) examMode.pick = pick;
    paint(q, value, targets);
  }

  // ---- Ecrans.
  const show = (...nodes) => body.replaceChildren(...nodes);
  const button = (text, onclick, props = {}) => el('button', text, { onclick, ...props });

  function intro() {
    const name = el('input', null, { id: 'take-name', maxLength: 60, autocomplete: 'off', placeholder: 'Prénom et nom' });
    name.setAttribute('aria-label', 'Votre prénom et votre nom');
    const start = button('Commencer', null, { type: 'submit', className: 'primary wide' });
    const form = el('form', null, {
      onsubmit: async e => {
        e.preventDefault();
        if (!name.value.trim()) return toast('Écrivez votre nom pour commencer.');
        start.disabled = true;
        if (!await put({ join: name.value.trim() })) start.disabled = false;
      },
    });
    form.append(name, start);
    const ready = () => {
      if (!start.isConnected) return;
      start.disabled = app.viewer.loading;
      start.textContent = app.viewer.loading ? 'Le modèle se charge…' : 'Commencer';
      if (app.viewer.loading) setTimeout(ready, 500);
    };
    show(
      el('p', `${data.count} question${data.count > 1 ? 's' : ''}, ${data.minutes ? `${data.minutes} minutes` : 'sans limite de temps'}.`),
      el('p', 'Votre nom et vos réponses sont transmis à l’ordinateur du professeur. Si vous quittez cette page pendant l’examen, il en est informé.', { className: 'hint' }),
      form);
    ready();
  }

  function asking() {
    const q = question(), value = answerOf();
    const nodes = [
      el('p', `Question ${k + 1} sur ${data.count} · ${TYPES[q.type]} · ${q.points} point${q.points > 1 ? 's' : ''}`, { className: 'meta take-kind' }),
      el('p', q.prompt, { className: 'take-prompt' }),
    ];
    if (finds(q.type)) {
      nodes.push(el('p', null, { className: 'hint take-status' }));
    } else if (typed(q)) {
      const input = el('input', null, { id: 'take-text', maxLength: 80, autocomplete: 'off', value: value?.text || '', placeholder: 'Votre réponse' });
      input.setAttribute('aria-label', 'Votre réponse');
      input.onchange = () => { if (input.value.trim() !== (answerOf()?.text || '')) answer({ text: input.value.trim() }); };
      input.onkeydown = e => { if (e.key === 'Enter') input.blur(); };
      nodes.push(input, el('p', null, { className: 'hint take-status' }));
    } else {
      const box = el('div', null, { className: 'take-choices' });
      for (const [n, i] of shuffled(q.choices.length, `${seed}:${k}`).entries()) {
        const choice = button(null, () => answer({ choice: i }), { className: 'answer' });
        choice.dataset.choice = i;
        choice.append(el('b', LETTERS[n]), el('span', q.choices[i]));
        box.append(choice);
      }
      nodes.push(box);
    }
    const dots = el('div', null, { className: 'take-dots' });
    dots.append(...order().map((_, i) => {
      const dot = button(String(i + 1), () => go(i));
      dot.setAttribute('aria-label', `Question ${i + 1}`);
      return dot;
    }));
    const moves = el('div', null, { className: 'row' });
    moves.append(button('Précédente', () => go(k - 1), { disabled: k === 0 }),
      button('Suivante', () => go(k + 1), { disabled: k === data.count - 1, className: k === data.count - 1 ? '' : 'primary' }));
    const hand = button('Rendre ma copie', () => {
      const missing = data.count - Object.keys(data.me.answers).length;
      if (!hand.dataset.sure) {
        hand.dataset.sure = '1';
        hand.textContent = missing ? `Confirmer : rendre avec ${missing} question${missing > 1 ? 's' : ''} sans réponse` : 'Confirmer : rendre ma copie';
        setTimeout(() => { hand.dataset.sure = ''; hand.textContent = 'Rendre ma copie'; }, 4000);
        return;
      }
      put({ submit: true });
    }, { id: 'take-submit', className: 'wide' });
    show(...nodes, moves, dots, hand);
    indicators();
    stage(q);
  }

  function indicators() {
    if (screen.split('/')[0] !== 'question') return;
    const value = answerOf(), q = question();
    for (const [i, index] of order().entries()) {
      const dot = body.querySelectorAll('.take-dots button')[i];
      dot.classList.toggle('done', !!data.me.answers[index]);
      dot.classList.toggle('here', i === k);
    }
    for (const b of body.querySelectorAll('.take-choices .answer')) b.classList.toggle('mine', value?.choice === Number(b.dataset.choice));
    const status = body.querySelector('.take-status');
    if (!status) return;
    if (typed(q)) status.textContent = value ? 'Réponse enregistrée.' : 'Le côté n’est pas exigé, mais un côté faux compte comme une erreur.';
    else {
      const where = sliced(q.type) ? 'sur la coupe' : 'sur le modèle';
      status.textContent = value ? `Réponse enregistrée (en surbrillance). Touchez ailleurs pour la changer.` : `Touchez la structure ${where}.`;
    }
  }

  function go(next) {
    if (next < 0 || next >= data.count || next === k) return;
    const input = $('take-text');
    if (input && input.value.trim() !== (answerOf()?.text || '')) answer({ text: input.value.trim() });
    k = next;
    screen = `question/${k}`;
    asking();
  }

  function finished() {
    scene++;
    examMode.pick = null;
    endExamSlice();
    mark([], false);
    show(el('p', data.me.submitted ? 'Votre copie est rendue.' : 'L’examen est terminé.', { className: 'take-prompt' }),
      el('p', `${Object.keys(data.me.answers).length} réponse(s) sur ${data.count} enregistrée(s). La correction s’affichera ici si le professeur la publie.`, { className: 'hint' }));
  }

  function corrected() {
    const { result, questions, me } = data;
    const list = el('ol', null, { className: 'take-result' });
    list.append(...order().map((index, i) => {
      const q = questions[index], given = me.answers[index], right = result.marks[index];
      const mine = !given ? 'sans réponse' : finds(q.type) ? given.name : typed(q) ? given.text : q.choices[given.choice];
      const row = button(null, () => stage(q, result.targets[index].length ? result.targets[index] : null), { className: right ? 'right' : 'wrong' });
      row.append(el('b', `${i + 1}. ${right ? 'Exact' : 'Erreur'}`), el('span', q.prompt),
        el('small', right ? `Réponse : ${mine}` : `Votre réponse : ${mine}. Attendu : ${result.solutions[index]}`));
      const item = el('li', null);
      item.append(row);
      return item;
    }));
    show(el('p', `${String(result.note).replace('.', ',')} / 20`, { className: 'take-note' }),
      el('p', `${result.points} point(s) sur ${result.total}. Touchez une question pour revoir la structure.`, { className: 'hint' }), list);
  }

  function update(next) {
    if (!next) return;
    data = next;
    if (data.female !== female) {
      leaving = true;
      switchBody(data.female);
      return;
    }
    $('take-title').textContent = data.title;
    deadline = data.left === null ? 0 : performance.now() + data.left;
    tick();
    const kind = !data.me ? 'intro' : data.result ? 'result' : !running() ? 'done' : 'question';
    const wanted = kind === 'question' ? `question/${k}` : kind;
    if (wanted === screen) return indicators();
    screen = wanted;
    ({ intro, question: asking, done: finished, result: corrected })[kind]();
  }

  function tick() {
    const left = Math.max(0, deadline - performance.now());
    $('take-time').textContent = running() && deadline ? clock(left) : '';
    $('take-time').classList.toggle('soon', !!deadline && left < 60_000);
    if (view && deadline && !left && running()) update(view());
  }
  const timer = setInterval(tick, 500);
  const away = () => { if (document.hidden && !leaving && running()) send({ away: true }); };
  document.addEventListener('visibilitychange', away);
  // Raccourcis et palette de commandes neutralises tant que l'examen est ouvert.
  const mute = e => { if (!e.target.closest?.('#exam-take')) e.stopImmediatePropagation(); };
  window.addEventListener('keydown', mute, true);

  current = {
    update,
    close(silent) {
      current = null;
      scene++;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', away);
      window.removeEventListener('keydown', mute, true);
      examMode.active = false;
      examMode.pick = null;
      document.body.classList.remove('examining');
      panel.hidden = true;
      body.replaceChildren();
      endExamSlice();
      if (!silent) reset();
      window.dispatchEvent(new Event('resize'));
    },
  };
  if (view) update(view());
  return current;
}

export function closeExam(silent) { current?.close(silent); }
