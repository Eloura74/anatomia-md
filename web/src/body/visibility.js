// Ce qui est affiche, ou, et comment la camera le cadre.
import * as THREE from 'three';
import { app, state } from '../core/app.js';
import { $ } from '../core/dom.js';
import { spread } from '../engine/layout.js';
import { renderLayers } from './systems.js';
import { scheduleLabels } from './overlay.js';

export const isShown = i => state.layers[app.meta.parts[i].layer] !== 2 && !state.hidden.has(i) && (!state.isolated || state.isolated.has(i));

export function refresh() {
  const { viewer } = app;
  if (state.scene) viewer.apply(state.scene); // animation de physiologie : elle choisit ce qui est montre
  else if (state.tour) {
    const { path, current } = state.tour;
    viewer.apply(i => ({ shown: path.has(i), ghost: !current.has(i), selected: current.has(i) }));
  } else {
    viewer.apply(i => {
      const ghost = state.layers[app.meta.parts[i].layer] === 1
        || ((state.context || state.reveal) && state.selection.size > 0 && !state.selection.has(i));
      return { shown: isShown(i) && !(state.explode && ghost), ghost, selected: state.selection.has(i) && !state.isolatedQuiet };
    });
  }
  layout();
  viewer.setClip(state.clip.axis, state.clip.position, state.clip.flip, state.clip.tilt);
  renderLayers();
  $('act-context').classList.toggle('on', state.context || state.reveal);
  $('btn-undo').disabled = state.history.length === 0;
  scheduleLabels();
}

export function remember() {
  state.history.push({ layers: state.layers.slice(), hidden: new Set(state.hidden), isolated: state.isolated && new Set(state.isolated) });
  if (state.history.length > 60) state.history.shift();
}
export function undo() {
  const last = state.history.pop();
  if (!last) return;
  Object.assign(state, last);
  refresh();
}

// Vue eclatee : une colonne par systeme pour le corps entier, sinon chaque piece s'ecarte des autres.
function layout() {
  const shown = [];
  app.viewer.parts.forEach(item => { if (item) { item.goal.set(0, 0, 0); if (item.mesh.visible) shown.push(item); } });
  if (!state.explode || !shown.length) return;
  const layerOf = item => app.meta.parts[item.index].layer;
  const used = [...new Set(shown.map(layerOf))].sort((a, b) => a - b);
  if (used.length > 1 && shown.length > 150) {
    for (const s of shown) s.goal.x = (used.indexOf(layerOf(s)) - (used.length - 1) / 2) * 0.78 * state.explode;
  } else spread(shown, state.explode);
}

export const frontView = () => app.viewer.flyTo(app.viewer.visibleBox());

export function frameSelection(direction) {
  const { viewer } = app;
  const only = state.tour ? state.tour.current : state.selection;
  const box = only.size ? viewer.visibleBox(i => only.has(i)) : viewer.visibleBox();
  if (box.isEmpty()) return viewer.flyTo(viewer.visibleBox(), direction);
  // En transparence, reculer pour garder des reperes autour de la structure.
  if (only.size && !state.tour && (state.context || state.reveal)) {
    box.expandByScalar(Math.max(0.05, box.getSize(new THREE.Vector3()).length() * 0.3));
  }
  viewer.flyTo(box, direction);
}
