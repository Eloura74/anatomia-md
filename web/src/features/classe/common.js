// Classe en direct, cote application : ce que le professeur montre et ce que l'eleve en reproduit.
import { app, state } from '../../core/app.js';
import { inStudio } from '../../body/modes.js';
import { currentView, restoreView } from '../view-link.js';
import { encodeView, readView } from '../share.js';
import { activeViewer, applyRender } from '../render-mode.js';
import { physiologyState, startPhysiology, stopPhysiology } from '../physiology/player.js';

const round = n => Math.round(n * 1000) / 1000;

// Ouverture de l'image : demi-hauteur visible a distance 1, et format.
const lensOf = viewer => [round(Math.tan(viewer.camera.fov * Math.PI / 360)), round(viewer.camera.aspect)];

export function screen() {
  const view = currentView();
  if (!view) return null;
  const hidden = inStudio() ? app.studio.state.hidden : state.hidden;
  if (hidden.size) view.h = [...hidden].join('.');
  const { render } = app.prefs.get();
  return { view: encodeView(view), render, physio: physiologyState(), lens: lensOf(activeViewer()) };
}

// Sur un ecran plus etroit que celui du professeur, la camera recule pour montrer au moins la meme chose.
export function fitted(cam, lens, own) {
  const v = String(cam || '').split(',').map(Number);
  if (v.length !== 6 || !v.every(Number.isFinite) || !lens) return v.length === 6 ? v : null;
  const small = ([half, aspect]) => half * Math.min(1, aspect);
  const factor = Math.min(3, Math.max(1, small(lens) / small(own)));
  const target = v.slice(3);
  return [...v.slice(0, 3).map((p, i) => round(target[i] + (p - target[i]) * factor)), ...target];
}

function aim(cam, lens) {
  const viewer = activeViewer();
  const v = fitted(cam, lens, lensOf(viewer));
  if (v) viewer.flyToPose(v.slice(0, 3), v.slice(3), 450);
}

// Applique les ecrans recus l'un apres l'autre ; seul le plus recent attend son tour.
export function createFollower() {
  let pending = null, busy = false, last = '', physio = '';

  async function apply(next) {
    const view = readView('#' + next.view);
    if (!view) return;
    if (document.documentElement.dataset.render !== next.render) applyRender(next.render);
    if (next.physio !== physio) {
      physio = next.physio;
      last = '';
      if (physio) {
        const [id, at] = physio.split('/');
        await startPhysiology(id, Number(at));
      } else stopPhysiology();
    }
    const key = next.view.replace(/(^|&)cam=[^&]*/, '');
    // Seule la camera a bouge : rien d'autre n'est reconstruit.
    if (key === last) return aim(view.cam, next.lens);
    if (!physio) {
      await restoreView({ ...view, cam: '' });
      last = key;
    }
    // La restauration cadre d'elle-meme : la camera du professeur passe apres.
    setTimeout(() => aim(view.cam, next.lens), 80);
  }

  return {
    async follow(next) {
      pending = next;
      if (busy) return;
      busy = true;
      while (pending) {
        const current = pending;
        pending = null;
        try { await apply(current); } catch (error) { console.warn('classe', error); }
      }
      busy = false;
    },
    forget() { last = ''; physio = physiologyState(); },
  };
}
