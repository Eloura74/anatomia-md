// Ce que montre et attend chaque etape du tutoriel (textes : content/lexique/tutoriel_fr.txt).
//   target : element a mettre en evidence ; before : prepare l'ecran ; done : geste reussi ; show : le faire a sa place.
import * as THREE from 'three';
import { app, state } from '../../core/app.js';
import { $, isSmall } from '../../core/dom.js';
import { conceptByName } from '../../body/concepts.js';
import { choose } from '../../body/selection.js';
import { preset } from '../../body/systems.js';
import { refresh } from '../../body/visibility.js';
import { inStudio, popover, setMode, syncClip } from '../../body/modes.js';
import { PRESETS } from '../../core/app.js';
import { ask } from '../ask/panel.js';
import { quiz } from '../quiz.js';
import { startPhysiology } from '../physiology/player.js';
import { startCompare } from '../compare/panel.js';
import { speaking } from '../speech.js';

const MUSCLE = 'long head of right biceps brachii';
const click = id => () => $(id).click();
const shown = id => () => !$(id).hidden;
const opened = id => () => $(id).open;
const eye = () => { const { camera, controls } = app.viewer; return camera.position.clone().sub(controls.target); };
const pick = name => { const concept = conceptByName.get(name); if (concept) choose(concept); };
const sheet = () => { if (!state.concept) pick(MUSCLE); $('info').classList.add('open'); };
const home = () => { $('info').classList.add('open'); $('info').scrollTop = 0; }; // le groupe voulu est ouvert par le tutoriel (revealHome)
const playing = () => document.body.classList.contains('physiology');

export const STEPS = {
  tourner: { before: s => { s.eye = eye(); }, done: s => eye().angleTo(s.eye) > 0.3, show: () => app.viewer.flyTo(app.viewer.visibleBox(), new THREE.Vector3(-0.9, 0.1, 0.6)) },
  zoomer: { before: s => { s.far = eye().length(); }, done: s => Math.abs(eye().length() / s.far - 1) > 0.18 && !app.viewer.flight, show: () => app.viewer.flyTo(new THREE.Box3(new THREE.Vector3(-0.25, 1.1, 0), new THREE.Vector3(0.25, 1.45, 0.15))) },
  choisir: { done: () => state.selection.size > 0, show: () => pick(MUSCLE) },
  fiche: { target: '#card', before: sheet },
  ecouter: { target: '#say-card', before: sheet, done: () => speaking() && $('say-card').classList.contains('on'), show: click('say-card'), quiet: true },
  relations: { target: '#relations', before: () => pick(MUSCLE), done: () => state.concept?.en !== MUSCLE || !$('relation').hidden || playing(), show: () => $('relations-list').querySelector('button')?.click() },
  isoler: { target: '#act-isolate', before: () => { state.isolated = null; refresh(); sheet(); }, done: () => !!state.isolated, show: click('act-isolate') },
  focus: { target: '#act-spot', before: sheet, done: () => state.context && !!state.isolated, show: click('act-spot') },
  chercher: {
    target: '.search', before: s => { s.concept = state.concept; }, done: s => state.concept && state.concept !== s.concept && !$('q').matches(':focus'),
    show: () => { $('q').value = 'fémur'; $('q').dispatchEvent(new Event('input')); setTimeout(() => pick('right femur'), 900); },
  },
  demander: { target: '#q', before: () => { if (!isSmall()) { $('answer').hidden = true; } }, done: () => !$('answer').hidden, show: () => ask('Qui fléchit le genou ?') },
  systemes: { target: '#presets', before: s => { if (isSmall()) $('systems').classList.add('open'); s.layers = state.layers.join(); }, done: s => state.layers.join() !== s.layers, show: () => preset(PRESETS[1]) },
  couper: { target: '#btn-clip', done: () => !!state.clip.axis, show: () => { if ($('pop-clip').hidden) popover('pop-clip'); state.clip.axis = 2; syncClip(); refresh(); } },
  tranches: { target: '#btn-slices', done: shown('slices'), show: click('btn-slices') },
  sonde: { target: '#btn-probe', done: shown('probe'), show: click('btn-probe') },
  lentille: { target: '#btn-lens', done: shown('lens'), show: click('btn-lens') },
  eclater: { target: '#btn-explode', done: () => state.explode > 0.1, show: () => { if ($('pop-explode').hidden) popover('pop-explode'); $('explode').value = 0.6; $('explode').dispatchEvent(new Event('input')); } },
  dissequer: { target: '#btn-dissect', before: s => { s.layers = state.layers.join(); }, done: s => state.layers.join() !== s.layers || state.hidden.size > 0, show: () => { if ($('pop-dissect').hidden) click('btn-dissect')(); $('dissect').value = 4; $('dissect').dispatchEvent(new Event('input')); } },
  mouvement: { target: '#motion-list', before: home, done: playing, show: () => startPhysiology('coude') },
  curseur: {
    target: '#physio-scrub-box', keep: true, before: async s => { if (!playing() || $('physio-scrub-box').hidden) await startPhysiology('coude'); s.moved = false; $('physio-scrub').addEventListener('input', () => { s.moved = true; }, { once: true }); },
    done: s => s.moved, show: () => { $('physio-scrub').value = 700; $('physio-scrub').dispatchEvent(new Event('input')); },
  },
  voyage: { target: '#btn-voyage', before: home, done: playing, show: () => startPhysiology('voyage') },
  trajets: { target: '#journey-list', before: home, done: playing, show: () => startPhysiology('v-urine') },
  vivant: { target: '#physio', before: () => startPhysiology('vivant') },
  physiologie: { target: '#btn-physio', done: shown('pop-physio'), show: click('btn-physio') },
  cliniques: { target: '#clinic-list', before: home, done: playing, show: () => startPhysiology('infarctus') },
  comprendre: { target: '#physio-tabs', before: async () => { if (!playing() || $('physio-tabs').hidden) await startPhysiology('hernie'); }, done: () => !$('physio-learn').hidden || !$('physio-ask').hidden, show: () => $('physio-tabs').children[1].click() },
  comparer: { target: '#btn-compare', before: home, done: () => document.body.classList.contains('comparing'), show: () => startCompare('bassin') },
  atelier: { target: '#mode-studio', done: inStudio, show: () => setMode('studio') },
  'atelier-outils': { target: '#studio-dock', studio: true, before: () => { if (!inStudio()) return setMode('studio'); } },
  parcours: { target: '#btn-learn', before: home, done: opened('learn'), show: click('btn-learn') },
  exercice: { target: '#btn-quiz-find', before: home, done: () => quiz.active, show: click('btn-quiz-name') },
  seance: { target: '#btn-seance', before: home, done: () => quiz.active, show: click('btn-seance') },
  reviser: { target: '#btn-learn', before: home, done: opened('learn'), show: click('btn-learn') },
  hologramme: { target: '#btn-holo', before: s => { s.render = app.prefs.get().render; }, done: s => app.prefs.get().render !== s.render, show: click('btn-holo'), after: s => app.prefs.set('render', s.render) },
  apparence: { target: '#btn-look', done: shown('prefs'), show: click('btn-look') },
  cours: { target: '#btn-lessons', done: shown('lesson'), show: click('btn-lessons') },
  partager: { target: '#btn-share', done: opened('share'), show: click('btn-share') },
  image: { target: '#btn-capture' },
  donnees: { target: '#btn-look', before: () => { if ($('prefs').hidden) $('btn-look').click(); $('data-save').scrollIntoView({ block: 'center' }); } },
  planche: { target: '#btn-plate', done: opened('plate'), show: click('btn-plate') },
  examen: { target: '#open-exam', before: home, done: shown('exam-editor'), show: click('open-exam') },
  corps: { target: '.sexes' },
  commandes: { target: '#btn-commands', done: opened('palette'), show: click('btn-commands') },
  aide: { target: '#btn-help' },
};
