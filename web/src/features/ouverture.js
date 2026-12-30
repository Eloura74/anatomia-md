// Ouverture : le coeur, puis les vaisseaux, le squelette, les nerfs et les muscles ; la camera recule, le titre se pose.
// Tout depend du seul temps ecoule (`frame`) : la meme image revient au meme instant, a l'ecran comme dans le film de presentation.
import * as THREE from 'three';
import { app, state } from '../core/app.js';
import { el } from '../core/dom.js';
import { child } from '../core/level.js';
import { refresh } from '../body/visibility.js';
import { reset } from '../body/selection.js';
import { clearEffects, rest, setEffect, wave } from '../engine/effects.js';
import { addCommands } from './commands.js';

export const LENGTH = 8.2; // secondes
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const ease = (from, to, x) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t); };
let now = null;
export const opening = () => !!now;

function prepare() {
  const { viewer, meta } = app, heart = new THREE.Box3(), parts = meta.parts;
  viewer.parts.forEach((item, i) => { if (item && parts[i].cat === 9 && parts[i].layer === 6) heart.union(item.box); });
  const centre = heart.getCenter(new THREE.Vector3()), whole = viewer.visibleBox();
  // Instant ou chaque piece s'allume : les vaisseaux d'apres leur distance au coeur, les os de haut en bas, puis le reste.
  const cues = viewer.parts.map((item, i) => {
    if (!item) return null;
    const { layer, cat } = parts[i], far = item.center.distanceTo(centre), high = 1 - item.center.y / 1.7;
    if (cat === 9 && layer === 6) return { at: 0, dim: 0, heart: true };
    if (layer === 3 || layer === 4) return { at: 1.35 + far * 2.1, dim: 0.35, glow: layer === 3 ? [1, 0.16, 0.05] : [0.12, 0.2, 1] };
    if (layer === 8) return { at: 3.3 + high * 1.5, dim: 0.4, glow: [0.5, 0.85, 1] };
    if (layer === 9) return { at: 3.8 + high * 1.2, dim: 0.2, glow: [0.3, 0.8, 0.2] };
    if (layer === 2) return { at: 2.7 + high * 1.5, dim: 0.5, glow: [0.5, 0.85, 1] };
    if (layer === 5) return { at: 3.5 + high * 1.2, dim: 0.3, glow: [0.5, 0.2, 0.42] };
    if (layer === 1) return { at: 4.5 + Math.abs(item.center.y - 1.2) * 1.3, dim: 0.4, glow: [1, 0.3, 0.12] };
    if (layer === 0 && parts[i].en === 'skin') return { at: 5.4, dim: 0.35, skin: true };
    return null;
  });
  return { cues, centre, whole, title: null, style: viewer.style };
}

// Image de l'ouverture a l'instant t.
export function frame(t) {
  const { viewer } = app, { cues, centre, whole } = now;
  // Deux battements par cycle, comme au stethoscope.
  const b = (t * 1.15) % 1, beat = Math.exp(-(((b - 0.12) / 0.055) ** 2)) + 0.55 * Math.exp(-(((b - 0.36) / 0.06) ** 2));
  let changed = false;
  viewer.parts.forEach((item, i) => {
    const cue = cues[i];
    if (!cue) return;
    const on = ease(cue.at, cue.at + 0.7, t), flash = Math.exp(-(((t - cue.at - 0.35) / 0.32) ** 2)), e = rest();
    if ((t >= cue.at) !== cue.shown) { cue.shown = t >= cue.at; changed = true; }
    if (cue.heart) { e.scale.multiplyScalar(1 - 0.05 * beat); e.glow = [1, 0.2, 0.08, 0.15 + 0.5 * beat]; e.alpha = 1; }
    else { e.alpha = on; e.glow = flash > 0.05 && cue.glow ? [...cue.glow, flash * 0.6] : [0, 0, 0, -(1 - on) - on * cue.dim * ease(5.6, 6.8, t) * (cue.skin ? 0 : 1)]; }
    setEffect(item, e);
  });
  if (changed) { state.scene = i => ({ shown: !!cues[i]?.shown, ghost: !!cues[i]?.skin, selected: false }); refresh(); }
  wave.uFlowOrigin.value.copy(centre); wave.uLive.value = t > 1.2 ? 0.45 : 0; // a pleine force, l'onde blanchirait les vaisseaux vus de pres wave.uBeat.value = b / 1.15;
  // Camera : du coeur au corps entier, en tournant.
  const back = ease(0.5, 6.2, t), middle = whole.getCenter(new THREE.Vector3()), size = whole.getSize(new THREE.Vector3()), turn = -1.15 + 1.35 * ease(0, 7.4, t), dir = new THREE.Vector3(Math.sin(turn), 0.16 - 0.1 * back, Math.cos(turn)).normalize();
  const near = 0.42, far = 0.84 * viewer.reach(size.multiplyScalar(1.04), new THREE.Vector3(0, 0, 1));
  viewer.flight = null;
  viewer.controls.target.copy(centre).lerp(middle, ease(1.6, 6.2, t));
  viewer.controls.target.y -= 0.13 * back; // place pour le titre, sous le corps
  viewer.camera.position.copy(viewer.controls.target).addScaledVector(dir, near * (far / near) ** back);
  viewer.invalidate();
  now.title.style.setProperty('--t', String(ease(5.7, 6.9, t) * (1 - ease(LENGTH - 0.5, LENGTH, t))));
}

export function setOpening() {
  if (now) return;
  const { viewer } = app;
  reset();
  now = prepare();
  now.hooks = viewer.cruise; viewer.cruise = null; // la camera obeit a l'ouverture seule
  viewer.controls.enabled = false;
  document.body.classList.add('opening');
  window.dispatchEvent(new Event('resize'));
  viewer.quiet = true; viewer.setStyle('lumiere'); viewer.quiet = false;
  viewer.shared.uReveal.value = 100; viewer.scan = null;
  now.title = el('div', null, { id: 'opening' });
  const name = el('p'); name.append('Anatomia ', el('em', 'MD'));
  now.title.append(name, el('small', 'Cliquez pour passer'));
  document.body.append(now.title);
  frame(0);
}
export function endOpening() {
  if (!now) return;
  const { viewer } = app, { title, hooks, style } = now;
  now = null;
  title.remove();
  viewer.cruise = hooks; viewer.controls.enabled = true;
  wave.uLive.value = 0;
  state.scene = null;
  clearEffects(viewer);
  document.body.classList.remove('opening');
  window.dispatchEvent(new Event('resize'));
  viewer.setStyle(style); // fondu vers le rendu choisi
  refresh();
  viewer.flyTo(viewer.visibleBox(), new THREE.Vector3(0.16, 0.04, 1));
}
// Joue l'ouverture ; repond quand elle est finie ou passee.
export function playOpening() {
  if (now || calm.matches) return Promise.resolve();
  setOpening();
  return new Promise(done => {
    let start = 0;
    const stop = event => { event?.stopPropagation?.(); for (const type of ['pointerdown', 'keydown']) window.removeEventListener(type, stop, true); if (now) endOpening(); done(); };
    for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, stop, true);
    const step = time => {
      if (!now) return;
      start ||= time;
      const t = (time - start) / 1000;
      if (t >= LENGTH) return stop();
      frame(t);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
// Au lancement : une fois par session, jamais en primaire (le corps y salue), ni sans carte graphique.
export function wantsOpening() {
  try { if (sessionStorage.getItem('anatomia.ouverture')) return false; sessionStorage.setItem('anatomia.ouverture', '1'); } catch { return false; }
  const { opening: choice } = app.prefs.get();
  if (child || choice === 'non') return false;
  if (choice === 'film') return 'film'; // une video ne demande pas de carte graphique
  return !app.viewer.software && !calm.matches;
}
export const bindOpening = () => addCommands(() => (child ? [] : [{ group: 'Présentation', title: 'Revoir l’ouverture animée', keywords: 'intro lancement video', run: playOpening }]));
