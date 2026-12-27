// Choix du rendu (classique, hologramme, rayons X), projections en relief et repere d'orientation.
import { app } from '../core/app.js';
import { $ } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { createCompass } from '../engine/compass.js';
import { inStudio } from '../body/modes.js';

export const RENDERS = { classic: 'Classique', gravure: 'Gravure', holo: 'Hologramme', lumiere: 'Lumière', xray: 'Rayons X' };

export const viewers = () => [app.viewer, app.studio?.viewer].filter(Boolean);
export const activeViewer = () => (inStudio() ? app.studio.viewer : app.viewer);

// Applique le rendu a la page (habillage) et aux vues 3D.
export function applyRender(name, targets = viewers()) {
  const root = document.documentElement;
  root.dataset.render = name;
  for (const viewer of targets) viewer.setStyle(name);
  const button = $('btn-holo');
  const night = !['classic', 'gravure'].includes(name);
  button.classList.toggle('on', night);
  button.setAttribute('aria-pressed', night);
}

export function toggleHolo() {
  app.prefs.set('render', ['classic', 'gravure'].includes(app.prefs.get().render) ? 'holo' : 'classic');
}

// ---- Projection : occupe tout l'ecran, on en sort avec Echap ou le bouton.
let before = null;
export function startProjection(kind) {
  const viewer = activeViewer();
  stopProjection();
  before = { viewer, style: viewer.style };
  // La pyramide demande un fond noir et des volumes lumineux.
  if (kind === 'pyramid') viewer.setStyle('holo');
  viewer.setProjection(kind);
  document.body.classList.add('projecting', kind);
  $('projection-bar').hidden = false;
  $('projection-flip').hidden = kind !== 'pyramid';
  $('projection-hint').textContent = kind === 'pyramid'
    ? 'Posez l’écran à plat et placez la pyramide au centre. Glissez pour faire tourner.'
    : 'Lunettes rouge (œil gauche) et cyan (œil droit). Glissez pour faire tourner.';
  viewer.resize();
  viewer.flyTo(viewer.visibleBox());
}
export function stopProjection() {
  if (!before) return;
  const { viewer, style } = before;
  before = null;
  viewer.setProjection(null);
  viewer.setStyle(style);
  document.body.classList.remove('projecting', 'pyramid', 'anaglyph');
  $('projection-bar').hidden = true;
  viewer.resize();
}

export function bindRenderMode() {
  $('btn-holo').onclick = toggleHolo;
  $('projection-quit').onclick = stopProjection;
  $('projection-flip').onclick = () => {
    const viewer = before.viewer;
    viewer.flat.apexDown = !viewer.flat.apexDown;
    viewer.invalidate();
    toast(viewer.flat.apexDown ? 'Montage : pointe de la pyramide contre l’écran.' : 'Montage : base large de la pyramide contre l’écran.');
  };
  for (const b of document.querySelectorAll('[data-projection]')) b.onclick = () => { $('prefs').hidden = true; startProjection(b.dataset.projection); };
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && before) { e.preventDefault(); stopProjection(); } }, true);
}

export function bindCompass(viewer, hostId) {
  createCompass($(hostId), viewer, direction => viewer.flyTo(viewer.visibleBox(), direction));
}
