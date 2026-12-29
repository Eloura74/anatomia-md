// Souris, doigt et clavier sur la vue du corps entier.
import * as THREE from 'three';
import { app, state, VIEWS } from '../core/app.js';
import { $ } from '../core/dom.js';
import { label } from '../core/text.js';
import { quiz } from '../features/quiz.js';
import { child, school } from '../core/level.js';
import { conceptOfPart } from './concepts.js';
import { refresh, undo, frameSelection } from './visibility.js';
import { select, isolate, hideSelection, reset } from './selection.js';
import { leaveModes, popover, syncClip, inStudio } from './modes.js';
import { addMeasurePoint, setMeasure } from './overlay.js';
import { showStep } from './tours.js';
import { toggleHolo } from '../features/render-mode.js';
import { gamePick } from '../features/ages/jeux.js';
import { scalpel, cut } from '../features/dissection.js';
import { probing, probeAt } from '../features/probe/panel.js';
import { exploreAt } from '../features/physiology/player.js';
import { lensOn, lensPick, toggleLens } from '../features/lens.js';
import { examMode } from '../features/exam/mode.js';

const lookFrom = name => app.viewer.flyTo(app.viewer.visibleBox(), new THREE.Vector3(...VIEWS[name]));

function click(event) {
  if (document.body.classList.contains('comparing')) return; // la comparaison a sa propre selection
  if (examMode.active) {
    const hit = examMode.pick && app.viewer.pick(event.clientX, event.clientY);
    if (hit) examMode.pick(hit.index);
    return;
  }
  if (document.body.classList.contains('physiology') && exploreAt(app.viewer.pick(event.clientX, event.clientY)?.index)) return;
  if (lensOn()) { const under = lensPick(event.clientX, event.clientY); if (under) select([under.index], conceptOfPart(under.index)); return; }
  if (probing()) { probeAt(event.clientX, event.clientY); return; }
  const hit = app.viewer.pick(event.clientX, event.clientY);
  if (state.measure) { if (hit) addMeasurePoint(hit.point); return; }
  if (quiz.active) { if (hit && quiz.finding) quiz.picked(hit.index, label(conceptOfPart(hit.index))); return; }
  if (state.tour) return;
  if (gamePick(hit)) return;
  if (scalpel()) { if (hit) cut(hit.index); return; }
  state.reveal = false;
  if (!hit) { if (!event.ctrlKey) select([], null); return; }
  if (event.ctrlKey || event.metaKey) {
    const next = new Set(state.selection);
    if (!next.delete(hit.index)) next.add(hit.index);
    const els = [...next];
    select(els, els.length ? { id: 'sélection', en: 'multiple selection', fr: `Sélection de ${els.length}`, els, set: next } : null);
    return;
  }
  // Aux niveaux scolaires, toucher une piece choisit tout ce que la fiche explique.
  const concept = conceptOfPart(hit.index);
  select(school ? concept.els : [hit.index], concept);
}

function bindPointer(canvas) {
  const { viewer } = app;
  let down = null, last = 0, hoverAt = 0;
  canvas.addEventListener('pointerdown', e => {
    down = { x: e.clientX, y: e.clientY, button: e.button };
    viewer.flight = null;
    // La dissection reste ouverte : on tourne le corps et on y clique avec elle.
    for (const id of ['pop-clip', 'pop-explode']) $(id).hidden = true;
    $('systems').classList.remove('open');
    $('results').hidden = true;
  });
  canvas.addEventListener('pointerup', e => {
    if (!down || down.button !== 0 || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { down = null; return; }
    down = null;
    const now = performance.now(), twice = now - last < 320;
    last = now;
    if (twice && !child && !document.body.classList.contains('comparing') && !examMode.active && !state.measure && !quiz.active && !state.tour && !scalpel() && !probing() && !lensOn()) { isolate(); return; }
    click(e);
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const tip = $('tip');
    if (e.buttons || performance.now() - hoverAt < 70) { if (e.buttons) tip.hidden = true; return; }
    hoverAt = performance.now();
    if (lensOn()) { tip.hidden = true; return; }
    const hit = viewer.pick(e.clientX, e.clientY);
    viewer.setHover(hit ? hit.index : null);
    tip.hidden = !hit || quiz.active || examMode.active;
    if (hit) {
      tip.textContent = label(app.meta.parts[hit.index]);
      tip.style.left = `${Math.min(e.clientX + 16, window.innerWidth - tip.offsetWidth - 8)}px`;
      tip.style.top = `${e.clientY + 16}px`;
    }
  });
  canvas.addEventListener('pointerleave', () => { $('tip').hidden = true; viewer.setHover(null); });
}

function bindDock() {
  const { viewer } = app;
  for (const b of $('views').children) b.onclick = () => lookFrom(b.dataset.view);
  $('btn-clip').onclick = () => popover('pop-clip');
  $('btn-explode').onclick = () => popover('pop-explode');
  for (const b of $('axes').children) b.onclick = () => {
    const axis = Number(b.dataset.axis);
    state.clip.axis = state.clip.axis === axis ? 0 : axis;
    syncClip(); refresh();
  };
  $('clip-pos').oninput = e => { state.clip.position = Number(e.target.value); if (!state.clip.axis) state.clip.axis = 2; syncClip(); refresh(); };
  $('clip-tilt').oninput = e => { state.clip.tilt = Number(e.target.value); refresh(); };
  $('clip-flip').onclick = () => { state.clip.flip = !state.clip.flip; syncClip(); refresh(); };
  $('clip-off').onclick = () => { state.clip.axis = 0; syncClip(); refresh(); };
  $('explode').oninput = e => {
    const first = state.explode === 0;
    state.explode = Number(e.target.value);
    setMeasure(false);
    refresh();
    if (first || state.explode === 0) viewer.flyTo(viewer.visibleBox());
  };
  $('explode').onchange = () => viewer.flyTo(viewer.visibleBox());
  $('btn-spin').onclick = () => {
    viewer.controls.autoRotate = !viewer.controls.autoRotate;
    viewer.controls.autoRotateSpeed = 1.2;
    $('btn-spin').classList.toggle('on', viewer.controls.autoRotate);
  };
  $('btn-undo').onclick = undo;
  $('btn-reset').onclick = reset;
  $('btn-systems').onclick = () => { $('info').classList.remove('open'); $('systems').classList.toggle('open'); };
}

function bindKeyboard() {
  window.addEventListener('keydown', e => {
    if (e.defaultPrevented || examMode.active || document.querySelector('dialog[open]')) return;
    const typing = e.target instanceof HTMLTextAreaElement || (e.target instanceof HTMLInputElement && e.target.type !== 'range');
    if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'o') return toggleHolo();
    if (inStudio()) {
      if (e.key === 'Escape') {
        if (quiz.active) quiz.stop();
        document.body.classList.remove('present');
        $('s-present').classList.remove('on');
      }
      return;
    }
    if (typing) return;
    if (quiz.active && e.key !== 'Escape') return;
    const key = e.key.toLowerCase();
    const view = Object.keys(VIEWS)[Number(key) - 1];
    if (key === '/') { e.preventDefault(); $('q').focus(); }
    else if ((e.ctrlKey || e.metaKey) && key === 'z') { e.preventDefault(); undo(); }
    else if (e.ctrlKey || e.metaKey || e.altKey) return;
    else if (key === 'i') isolate();
    else if (key === 'h') hideSelection();
    else if (key === 'f') frameSelection();
    else if (key === 't') $('btn-labels').click();
    else if (key === 'l') toggleLens();
    else if (key === 'm') $('btn-measure').click();
    else if (view) lookFrom(view);
    else if (key === ' ' && state.tour) { e.preventDefault(); showStep(state.tour.step + 1); }
    else if (key === 'backspace' && state.tour) showStep(state.tour.step - 1);
    else if (key === 'escape') {
      if (state.tour || quiz.active || state.measure) leaveModes();
      else if (state.selection.size) select([], null);
    }
  });
}

export function bindInput() {
  bindPointer(app.viewer.canvas);
  bindDock();
  bindKeyboard();
  window.addEventListener('resize', () => app.viewer.resize());
}
