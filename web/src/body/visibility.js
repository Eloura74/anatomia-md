// Ce qui est affiche, ou, et comment la camera le cadre.
import * as THREE from 'three';
import { app, state, LAYERS } from '../core/app.js';
import { discreet } from '../core/level.js';
import { $ } from '../core/dom.js';
import { spread } from '../engine/layout.js';
import { renderLayers } from './systems.js';
import { scheduleLabels } from './overlay.js';

export const isShown = i => state.layers[app.meta.parts[i].layer] !== 2 && !state.hidden.has(i) && (!discreet.has(i) || state.selection.has(i) || !!state.isolated) && (!state.isolated || state.isolated.has(i));

// Corps feminin : la silhouette est dessinee et ne suit pas chaque organe. Tant que la peau est pleine et entiere, l'interieur
// n'est donc pas dessine (rien n'est supprime) ; en coupe, en vue eclatee ou en transparence, il reapparait.
const isSkin = part => part.en === 'skin', drawn = part => part.src === 'mh';
let skinIndex;
function covered() {
  if (app.meta.sex !== 'f' || state.clip.axis || state.explode || state.context || state.reveal && state.selection.size) return false;
  skinIndex ??= app.meta.parts.findIndex(isSkin);
  return !!app.viewer.parts[skinIndex] && isShown(skinIndex) && state.layers[0] === 0;
}
// Les yeux dessines ne servent qu'a la silhouette : partout ailleurs, on voit ceux de l'atlas.
const drawnEye = part => drawn(part) && part.en === 'eyeball';

export function refresh() {
  // Un ancien lien ou un monde du primaire ne decrit que huit systemes : les suivants sont masques.
  for (const { id } of LAYERS) state.layers[id] ??= 2;
  const { viewer } = app;
  if (state.scene) viewer.apply(state.scene); // animation de physiologie : elle choisit ce qui est montre
  else if (state.tour) {
    const { path, current } = state.tour;
    viewer.apply(i => ({ shown: path.has(i), ghost: !current.has(i), selected: current.has(i) }));
  } else {
    const cover = covered();
    viewer.apply(i => {
      const part = app.meta.parts[i];
      if (cover ? !drawn(part) && !state.selection.has(i) : drawnEye(part)) return { shown: false, ghost: false, selected: false };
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
