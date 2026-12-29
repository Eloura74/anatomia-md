// Galerie : toutes les animations en images, rangees par genre, avec recherche. Et le film de presentation.
// Les apercus (static/animations) sont pris dans l'application par scripts/galerie/apercus.mjs.
import { app } from '../core/app.js';
import { $, el } from '../core/dom.js';
import { child } from '../core/level.js';
import { fold } from '../core/text.js';
import { embedded } from '../data/loader.js';
import { female } from '../body/sex.js';
import { animationKinds, startPhysiology, stopPhysiology } from './physiology/player.js';
import { playOpening } from './ouverture.js';
import { addCommands } from './commands.js';
import { hush } from './speech.js';

const KINDS = [['motion', 'Le corps en mouvement'], ['other', 'Les fonctions'], ['journey', 'Voyages dans le corps'], ['clinical', 'Cas cliniques']];
const pictures = () => !embedded('atlas') && !female;
export const hasFilm = () => !embedded('atlas');

export function openGallery(kind) {
  const dialog = el('dialog', null, { id: 'gallery' }), head = el('header'), find = el('input', null, { type: 'search', placeholder: 'Chercher une animation', id: 'gallery-find' }), body = el('div');
  dialog.setAttribute('aria-labelledby', 'gallery-title');
  find.setAttribute('aria-label', 'Chercher une animation');
  head.append(el('h2', 'Animations', { id: 'gallery-title' }), find, el('button', 'Fermer', { autofocus: true, onclick: () => dialog.close() }));
  const all = animationKinds(), cards = [];
  for (const [id, title] of KINDS) {
    const list = all.filter(a => a.kind === id);
    if (!list.length) continue;
    const section = el('section'), grid = el('ul');
    section.dataset.kind = id;
    for (const a of list) {
      const row = el('li'), button = el('button', null, { onclick: () => { dialog.close(); startPhysiology(a.id); } });
      button.dataset.animation = a.id;
      if (pictures()) { const image = el('img', null, { src: `animations/${a.id}.webp`, alt: '', loading: 'lazy', width: 400, height: 250 }); image.onerror = () => image.remove(); button.append(image); }
      button.append(el('b', a.title), el('small', a.steps > 1 ? `${a.steps} étapes` : 'en continu'));
      row.append(button); grid.append(row);
      cards.push([row, fold(`${a.title} ${a.words}`), section]);
    }
    section.append(el('h3', title), grid); body.append(section);
  }
  const none = el('p', 'Aucune animation ne correspond.', { className: 'hint', hidden: true });
  find.oninput = () => {
    const words = fold(find.value).split(/\s+/).filter(Boolean);
    for (const [row, text] of cards) row.hidden = !words.every(w => text.includes(w));
    for (const section of body.children) section.hidden = ![...section.querySelectorAll('li')].some(r => !r.hidden);
    none.hidden = cards.some(([row]) => !row.hidden);
  };
  dialog.append(head);
  if (hasFilm() && !child) {
    const row = el('div', null, { className: 'row' });
    row.append(el('button', 'Voir le film de présentation', { id: 'gallery-film', onclick: () => { dialog.close(); playFilm(); } }), el('button', 'Revoir l’ouverture', { onclick: () => { dialog.close(); playOpening(); } }));
    dialog.append(row);
  }
  dialog.append(body, none);
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
  if (kind) body.querySelector(`[data-kind="${kind}"]`)?.scrollIntoView();
}

// Le film, en plein cadre. Repond quand il est fini ou ferme.
export function playFilm() {
  stopPhysiology(); hush();
  const dialog = el('dialog', null, { id: 'film-box' }), video = el('video', null, { src: 'presentation/film.mp4', poster: 'presentation/film.webp', controls: true, autoplay: true, playsInline: true });
  dialog.setAttribute('aria-label', 'Film de présentation');
  dialog.append(video, el('button', 'Fermer', { onclick: () => dialog.close() }));
  document.body.append(dialog);
  dialog.showModal();
  // Un navigateur peut refuser le son sans geste : le film part alors muet, le son se remet d'un clic.
  video.play().catch(() => { video.muted = true; video.play().catch(() => {}); });
  return new Promise(done => {
    video.onended = () => dialog.close();
    dialog.addEventListener('close', () => { video.pause(); video.removeAttribute('src'); video.load(); dialog.remove(); done(); });
  });
}

export function bindGallery() {
  $('open-gallery').onclick = () => openGallery();
  $('pop-gallery').onclick = () => { $('pop-physio').hidden = true; openGallery(); };
  addCommands(() => [
    { group: 'Animation', title: 'Galerie des animations', keywords: 'images apercus toutes', run: () => openGallery() },
    ...(hasFilm() && !child ? [{ group: 'Présentation', title: 'Voir le film de présentation', keywords: 'video pub publicite lancement', run: playFilm }] : []),
  ]);
}
