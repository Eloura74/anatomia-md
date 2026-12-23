// Visites guidees : etapes avec camera, texte et source.
import { app, state } from '../core/app.js';
import { $, el } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { conceptByName } from './concepts.js';
import { refresh } from './visibility.js';
import { showSheet } from './selection.js';
import { leaveModes, syncClip } from './modes.js';

export function startTour(tour) {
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

export function showStep(n) {
  const tour = state.tour;
  if (!tour) return;
  const { viewer } = app;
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

export function bindTours() {
  $('tour-list').replaceChildren(...app.meta.tours.map(t => {
    const button = el('button', null, { onclick: () => startTour(t) });
    button.append(el('span', t.title), el('small', `${t.steps.length} étapes`));
    return button;
  }));
  $('tour-prev').onclick = () => showStep(state.tour.step - 1);
  $('tour-next').onclick = () => showStep(state.tour.step + 1);
  $('tour-play').onclick = () => {
    state.tour.playing = !state.tour.playing;
    state.tour.clock = performance.now();
    $('tour-play').classList.toggle('on', state.tour.playing);
  };
  $('tour-quit').onclick = () => { leaveModes(); app.viewer.flyTo(app.viewer.visibleBox()); };
  app.viewer.onFrame.push(now => { if (state.tour?.playing && now - state.tour.clock > 6000) showStep(state.tour.step + 1); });
}
