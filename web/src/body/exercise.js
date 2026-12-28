// Exercices sur le corps entier : choix des structures et mise en scene des questions.
import * as THREE from 'three';
import { app, state } from '../core/app.js';
import { $ } from '../core/dom.js';
import { label } from '../core/text.js';
import { toast } from '../core/toast.js';
import { quiz } from '../features/quiz.js';
import { mains, school } from '../core/level.js';
import { concepts } from './concepts.js';
import { refresh, isShown } from './visibility.js';
import { choose, showSheet } from './selection.js';
import { leaveModes, syncClip } from './modes.js';

function pool(kind) {
  const { viewer, meta } = app;
  const size = new THREE.Vector3();
  const big = c => c.els.some(i => viewer.parts[i] && viewer.parts[i].box.getSize(size).length() > 0.035);
  const found = (school ? mains(concepts) : concepts.filter(c => c.fr && c.els.length <= 4)).filter(c => c.els.every(isShown)
    && state.layers[meta.parts[c.els[0]].layer] === 0 && big(c));
  const item = c => ({ name: label(c), ids: c.set, group: meta.parts[c.els[0]].layer, concept: c });
  if (kind === 'name') return found.map(item);
  // Localiser : seulement des structures qu'un clic peut atteindre.
  const out = [], names = new Set(), order = found.map((c, i) => [Math.random(), i]).sort((a, b) => a[0] - b[0]);
  const stop = performance.now() + 1500;
  for (const [, i] of order) {
    if (out.length >= 24 || performance.now() > stop) break;
    const c = found[i];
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
  const box = app.viewer.visibleBox(i => ids.has(i));
  box.expandByScalar(Math.max(margin, box.getSize(new THREE.Vector3()).length() * 0.45));
  app.viewer.flyTo(box);
}

export const bodyHooks = {
  pool,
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

export function startQuiz(kind = 'find', hooks = bodyHooks) {
  const { viewer } = app;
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
  if (!quiz.start(hooks, kind)) toast('Affichez au moins un système (plein) pour commencer.');
}

export function bindExercises() {
  $('btn-quiz-find').onclick = () => startQuiz('find');
  $('btn-quiz-name').onclick = () => startQuiz('name');
}
