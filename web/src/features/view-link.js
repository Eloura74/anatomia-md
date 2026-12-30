// Lien de vue : decrire ce qui est affiche, puis le reconstruire.
import { female, switchBody } from '../body/sex.js';
import { app, state } from '../core/app.js';
import { $ } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { conceptByName } from '../body/concepts.js';
import { refresh } from '../body/visibility.js';
import { select, isolate, reset } from '../body/selection.js';
import { setMode, syncClip, inStudio } from '../body/modes.js';
import { focusOn } from './links.js';
import { startTour, showStep } from '../body/tours.js';
import { decodeCamera, encodeCamera, encodeView, showShare } from './share.js';

// Retourne null si la vue ne peut pas encore etre decrite (organe en cours de chargement).
export function currentView() {
  if (inStudio()) {
    const view = app.studio.snapshot();
    return view && { ...view, cam: encodeCamera(app.studio.viewer) };
  }
  const concept = state.concept && conceptByName.get(state.concept.en) === state.concept ? state.concept : null;
  const c = state.clip;
  return {
    m: 'c', f: female ? 1 : '', l: state.layers.join(''), s: concept?.en || '', iso: state.isolated && concept ? 1 : '', n: state.isolated && state.context && concept ? 1 : '',
    r: !state.isolated && (state.reveal || state.context) ? 1 : '', x: state.explode || '',
    cl: c.axis ? [c.axis, c.position, c.tilt, c.flip ? 1 : 0].join(',') : '',
    t: state.tour ? app.meta.tours.findIndex(t => t.title === state.tour.title) : '', e: state.tour ? state.tour.step : '',
    cam: encodeCamera(app.viewer),
  };
}

// Numeros de pieces separes par des points, tels que la classe en direct les transmet.
export const readList = (text, count) => new Set(String(text || '').split('.').filter(Boolean).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n < count));

// Un lien peut venir de n'importe qui : chaque valeur est verifiee avant usage.
export async function restoreView(raw, { smooth = false } = {}) {
  // Une vue gardee en memoire a encore ses nombres ; celle d'un lien n'a que du texte.
  const view = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, String(v ?? '')]));
  // La camera arrive en douceur pendant une presentation, d'un coup a l'ouverture d'un lien.
  const aim = viewer => setTimeout(() => decodeCamera(viewer, view.cam, smooth), 60);
  if (view.m === 'o') {
    if (!app.studio) return;
    if (!inStudio()) await setMode('studio', view.o);
    if (await app.studio.restore(view)) aim(app.studio.viewer);
    return;
  }
  // La vue concerne l'autre corps : changer, puis retrouver la meme adresse.
  if ((view.f === '1') !== female && switchBody(!female, encodeView(view))) return;
  await setMode('body');
  reset();
  if (/^[012]{8}([012]{2})?$/.test(view.l || '')) state.layers = [...view.l].map(Number);
  const concept = conceptByName.get(view.s);
  if (concept) {
    for (const i of concept.els) if (state.layers[app.meta.parts[i].layer] === 2) state.layers[app.meta.parts[i].layer] = 0;
    select(concept.els, concept);
    state.reveal = view.r === '1';
    if (view.n === '1') focusOn(concept); else if (view.iso === '1') isolate();
  }
  if (view.h) state.hidden = readList(view.h, app.meta.parts.length);
  state.explode = Math.min(1, Math.max(0, Number(view.x) || 0));
  $('explode').value = state.explode;
  const [axis, position, tilt, flip] = (view.cl || '').split(',').map(Number);
  if ([1, 2, 3].includes(axis)) Object.assign(state.clip, { axis, position: position || 0, tilt: Number.isFinite(tilt) ? tilt : 0.5, flip: flip === 1 });
  syncClip();
  refresh();
  const tour = app.meta.tours[Number(view.t)];
  if (view.t !== undefined && view.t !== '' && tour) { startTour(tour); showStep(Number(view.e) || 0); }
  aim(app.viewer);
}

export function shareCurrentView() {
  const view = currentView();
  if (view) showShare(view, toast);
}
