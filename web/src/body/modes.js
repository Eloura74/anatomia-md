// Passage d'un mode a l'autre : visite, exercice, mesure, coupe, corps entier ou organe.
import { app, state } from '../core/app.js';
import { $ } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { quiz } from '../features/quiz.js';
import { refresh } from './visibility.js';
import { female } from './sex.js';
import { setMeasure, scheduleLabels } from './overlay.js';

const POPOVERS = ['pop-clip', 'pop-lens', 'pop-explode', 'pop-dissect', 'pop-physio'];

export function closePopovers(keep) {
  for (const id of POPOVERS) if (id !== keep) $(id).hidden = true;
  $('btn-explode').classList.toggle('on', state.explode > 0);
  $('btn-clip').classList.toggle('on', !!state.clip.axis);
}

// Les fonctions qui occupent la vue s'inscrivent ici pour etre arretees au changement de mode.
const leaving = [];
export const onLeave = stop => leaving.push(stop);

// keep : panneau qui demande a quitter les autres activites sans se fermer lui-meme.
export function leaveModes(keep) {
  for (const stop of leaving) stop(keep);
  quiz.stop();
  closePopovers(keep);
  if (state.tour) { state.tour = null; $('tour').hidden = true; state.selection = new Set(); refresh(); }
  if (state.measure) setMeasure(false);
}

export function syncClip() {
  for (const b of $('axes').children) b.classList.toggle('on', Number(b.dataset.axis) === state.clip.axis);
  $('clip-pos').value = state.clip.position;
  $('clip-tilt').value = state.clip.tilt;
  $('clip-flip').classList.toggle('on', state.clip.flip);
  $('btn-clip').classList.toggle('on', !!state.clip.axis || !$('pop-clip').hidden);
}

export function popover(id) {
  const open = $(id).hidden;
  for (const other of POPOVERS) $(other).hidden = true;
  $(id).hidden = !open;
  $('systems').classList.remove('open');
  syncClip();
  $('btn-explode').classList.toggle('on', !$('pop-explode').hidden || state.explode > 0);
}

// Structure du corps entier -> organe disponible dans l'atelier.
const STUDIO_OF = [
  [/heart/, 'coeur'], [/brain|cerebr|cerebell|thalam|pons|medulla oblongata|hippocamp/, 'cerveau'], [/kidney|ureter/, 'reins'],
  [/liver|gallbladder|bile/, 'foie'], [/lung|bronch|trachea/, 'poumons'], [/eyeball|cornea|\blens\b|iris/, 'oeil'],
  [/colon|jejunum|ileum|duodenum|pancreas|intestine|rectum/, 'digestif'], [/bladder|prostate|urethra|seminal|deferent|vas deferens/, 'pelvis'],
  [/patella|menisc/, 'genou'], [/spinal cord|vertebra/, 'rachis'], [/spleen/, 'rate'],
];
// Le corps feminin a ses propres organes detailles pour l'appareil genital, le sein et le bassin.
const STUDIO_OF_FEMALE = [
  [/uterus|uterine|ovar|vagina|cervix|fallopian|mesosalpinx|ampulla/, 'uterus'], [/mammary|nipple|areola|breast|lactiferous/, 'sein'],
  [/bladder|urethra|pubis|ilium|ischium/, 'bassin'],
];
export const studioOf = concept => concept && [...(female ? STUDIO_OF_FEMALE : []), ...STUDIO_OF].find(([re]) => re.test(concept.en))?.[1];

export const inStudio = () => document.body.classList.contains('studio');

export async function setMode(mode, organ) {
  const toStudio = mode === 'studio';
  if (toStudio && !app.studio) return toast('Les organes détaillés se chargent encore.');
  if (toStudio) leaveModes(); else { for (const stop of leaving) stop(); quiz.stop(); }
  document.body.classList.toggle('studio', toStudio);
  document.body.classList.remove('present');
  $('s-present').classList.remove('on');
  $('mode-studio').classList.toggle('on', toStudio);
  $('mode-body').classList.toggle('on', !toStudio);
  $('tip').hidden = true;
  if (toStudio) await (organ ? app.studio.open(organ) : app.studio.show());
  else { app.viewer.resize(); scheduleLabels(); }
}

export function bindModes() {
  $('mode-body').onclick = () => setMode('body');
  $('mode-studio').onclick = () => setMode('studio');
  $('act-studio').onclick = () => setMode('studio', studioOf(state.concept));
}
