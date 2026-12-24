// Lecteur des animations de physiologie : enchaine les phases et applique les effets aux pieces.
import * as THREE from 'three';
import { app, state } from '../../core/app.js';
import { female } from '../../body/sex.js';
import { $, el } from '../../core/dom.js';
import { toast } from '../../core/toast.js';
import { refresh } from '../../body/visibility.js';
import { setMode, leaveModes, onLeave, closePopovers, popover, inStudio, syncClip } from '../../body/modes.js';
import { showSheet } from '../../body/selection.js';
import { clearEffects, rest, setEffect, wave } from '../../engine/effects.js';
import { addCommands } from '../commands.js';
import { SCENARIOS } from './scenarios.js';
import { drawTrace } from './trace.js';

const SECONDS = 5; // duree de lecture d'une phase, sans rapport avec la duree reelle
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
let run = null;

// Le corps feminin garde les animations d'organes et la digestion, sans la bouche (il n'a pas de dents). Les
// autres animations du corps entier s'appuient sur des pieces qu'il n'a pas.
const scenarios = () => (!female ? app.meta.physiology : app.meta.physiology
  .filter(s => SCENARIOS[s.id]?.organ || s.id === 'digestion')
  .map(s => (s.id === 'digestion' ? { ...s, phases: s.phases.filter(p => p.id !== 'bouche') } : s)));
const info = id => scenarios().find(s => s.id === id);
let watcher = null;
// Prevenu a chaque phase affichee (et a la fermeture).
export const onPhase = fn => { watcher = fn; };
// La phase affichee, sous la forme "coeur/2" (vide quand l'animation est fermee).
export const physiologyState = () => (run ? `${run.text.id}/${run.phase}` : '');
const smooth = x => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

// Effet vise pour une piece pendant une phase : les regles qui la concernent, dans l'ordre.
function target(part, item, rules) {
  const out = { ...rest(), pulse: 0, solid: false };
  for (const [test, props] of rules) {
    if (!test(part)) continue;
    const { scale, shift, ...others } = props;
    Object.assign(out, others);
    if (scale) out.scale = new THREE.Vector3(...scale);
    if (shift) out.shift = new THREE.Vector3(...(typeof shift === 'function' ? shift(item.center) : shift));
  }
  return out;
}

function prepare(scenario, text, viewer, parts) {
  const targets = text.phases.map(phase => viewer.parts.map((item, i) =>
    item && target(parts[i], item, [...scenario.base, ...(scenario.phases[phase.id] || [])])));
  if (scenario.wave) {
    const box = new THREE.Box3();
    viewer.parts.forEach((item, i) => { if (item && scenario.wave.around(parts[i])) box.union(item.box); });
    box.getCenter(wave.uFlowOrigin.value);
    // L'onde de la digestion part du haut : la bouche.
    wave.uFlowFreq.value = scenario.wave.frequency;
  }
  return targets;
}

export async function startPhysiology(id, at = 0) {
  const scenario = SCENARIOS[id], text = info(id);
  if (!scenario || !text) return;
  if (scenario.organ) {
    if (!app.studio) return toast('Les organes détaillés se chargent encore.');
    if (app.account?.locked(scenario.organ)) return app.account.offers();
    stopPhysiology();
    await setMode('studio', scenario.organ);
    if (app.studio.organ?.id !== scenario.organ) return toast('Cette animation ne peut pas être affichée.');
    $('s-reset')?.click();
  } else {
    if (app.viewer.loading) return toast('Le corps finit de se charger.');
    await setMode('body');
    leaveModes();
    showSheet(null);
    state.selection = new Set();
    state.explode = 0;
    $('explode').value = 0;
    state.clip.axis = 0;
    syncClip();
  }
  closePopovers();
  const viewer = scenario.organ ? app.studio.viewer : app.viewer;
  const parts = scenario.organ ? app.studio.organ.parts : app.meta.parts;
  run = {
    scenario, text, viewer, parts, phase: 0, elapsed: 0, playing: !calm.matches, speed: 1, last: performance.now(), drawn: 0,
    targets: prepare(scenario, text, viewer, parts),
  };
  if (!viewer.physiologyHook) { viewer.physiologyHook = true; viewer.onFrame.push(now => frame(viewer, now)); }
  document.body.classList.add('physiology');
  $('physio').hidden = false;
  $('physio-trace-box').hidden = !scenario.trace;
  $('physio-legend').hidden = !scenario.legend;
  $('physio-legend').replaceChildren(...(scenario.legend || []).map(([color, label]) => {
    const dot = el('i'), item = el('span');
    dot.style.background = color;
    item.append(dot, label);
    return item;
  }));
  $('physio-source').textContent = `${text.source} · non relu`;
  showPhase(at);
  window.dispatchEvent(new Event('resize'));
  const frameBox = scenario.frame ? viewer.visibleBox(i => scenario.frame(parts[i])) : viewer.visibleBox();
  if (!frameBox.isEmpty()) viewer.flyTo(frameBox.expandByScalar(scenario.organ ? 0 : 0.04), new THREE.Vector3(0.12, 0.05, 1));
}

export function stopPhysiology() {
  if (!run) return;
  const { viewer, scenario } = run;
  run = null;
  clearEffects(viewer);
  document.body.classList.remove('physiology');
  $('physio').hidden = true;
  watcher?.(null);
  window.dispatchEvent(new Event('resize'));
  if (!scenario.organ) { state.scene = null; refresh(); }
}

function showPhase(n) {
  const count = run.text.phases.length;
  run.phase = ((n % count) + count) % count;
  run.elapsed = 0;
  const phase = run.text.phases[run.phase];
  $('physio-title').textContent = `${run.text.title} · ${run.phase + 1} sur ${count}`;
  $('physio-phase').textContent = phase.title;
  $('physio-text').textContent = phase.text;
  $('physio-play').textContent = run.playing ? 'Pause' : 'Lecture';
  [...$('physio-steps').children].length === count || $('physio-steps').replaceChildren(...run.text.phases.map(() => el('i')));
  [...$('physio-steps').children].forEach((dot, i) => dot.classList.toggle('on', i <= run.phase));
  if (!run.scenario.organ) {
    const current = run.targets[run.phase], { show } = run.scenario;
    state.scene = i => {
      const how = show(run?.parts[i] || app.meta.parts[i]);
      const solid = current[i]?.solid;
      return { shown: !!how || !!solid, ghost: how === 'ghost' && !solid, selected: false };
    };
    refresh();
  }
  apply(run.playing ? 0 : 1);
  watcher?.({ scenario: run.text.id, id: phase.id, text: phase.text });
}

// progress : avancement dans la phase, de 0 (depart de la precedente) a 1 (objectif atteint).
function apply(progress) {
  const { viewer, targets, phase } = run;
  const previous = targets[(phase + targets.length - 1) % targets.length], current = targets[phase];
  const move = calm.matches ? 1 : smooth(progress / 0.65), light = calm.matches ? 1 : smooth(progress * 5);
  const beat = run.playing && !calm.matches ? Math.sin(performance.now() / 220) : 0;
  viewer.parts.forEach((item, i) => {
    if (!item) return;
    const a = previous[i], b = current[i];
    const mix = (x, y, t) => x + (y - x) * t;
    setEffect(item, {
      glow: b.glow.map((value, k) => mix(a.glow[k], value, light)),
      flow: b.flow,
      alpha: mix(a.alpha, b.alpha, light),
      scale: a.scale.clone().lerp(b.scale, move).multiplyScalar(1 + b.pulse * beat),
      shift: a.shift.clone().lerp(b.shift, move),
    });
  });
  viewer.invalidate();
}

function frame(viewer, now) {
  if (!run || run.viewer !== viewer) return;
  // Un autre organe a ete ouvert : l'animation n'a plus d'objet.
  if (run.scenario.organ && (!inStudio() || app.studio.organ?.id !== run.scenario.organ)) return stopPhysiology();
  if (now - run.last < 33) return;
  const dt = Math.min(0.1, (now - run.last) / 1000);
  run.last = now;
  if (run.playing) {
    run.elapsed += dt * run.speed;
    wave.uFlowTime.value += dt * run.speed;
    if (run.elapsed >= SECONDS) return showPhase(run.phase + 1);
    apply(run.elapsed / SECONDS);
  }
  if (run.scenario.trace) {
    const [from, to] = run.scenario.trace[run.text.phases[run.phase].id];
    drawTrace($('physio-trace'), from + (to - from) * (run.playing ? run.elapsed / SECONDS : 1));
  }
}

// Raccourci propose sur la fiche des organes qui ont une animation.
const OF_ORGAN = { coeur: ['coeur', 'Voir le cycle cardiaque'], poumons: ['respiration', 'Voir la respiration'], digestif: ['digestion', 'Voir la digestion'] };
export function physiologyButton(organ) {
  const [id, label] = OF_ORGAN[organ] || [];
  if (!id) return [];
  const button = el('button', label, { className: 'primary wide', onclick: () => startPhysiology(id) });
  button.dataset.physio = id;
  return [button];
}

export function bindPhysiology() {
  const buttons = where => scenarios().map(s => {
    const button = el('button', null, { onclick: () => startPhysiology(s.id) });
    button.dataset.physio = s.id;
    button.append(el('span', s.title), where ? el('small', `${s.phases.length} phases`) : '');
    return button;
  });
  $('physio-list').replaceChildren(...buttons(true));
  $('pop-physio-list').replaceChildren(...buttons(false));
  $('btn-physio').onclick = () => popover('pop-physio');
  $('physio-prev').onclick = () => { run.playing = false; showPhase(run.phase - 1); };
  $('physio-next').onclick = () => { run.playing = false; showPhase(run.phase + 1); };
  $('physio-play').onclick = () => {
    run.playing = !run.playing;
    run.last = performance.now();
    $('physio-play').textContent = run.playing ? 'Pause' : 'Lecture';
    if (!run.playing) apply(1); else run.elapsed = 0;
  };
  $('physio-speed').onchange = e => { if (run) run.speed = Number(e.target.value); };
  $('physio-quit').onclick = () => {
    const viewer = run?.viewer;
    stopPhysiology();
    viewer?.flyTo(viewer.visibleBox());
  };
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && run) { e.preventDefault(); $('physio-quit').click(); } }, true);
  onLeave(stopPhysiology);
  addCommands(() => scenarios().map(s => ({ group: 'Physiologie', title: s.title, keywords: 'animation fonctionnement', run: () => startPhysiology(s.id) })));
}
