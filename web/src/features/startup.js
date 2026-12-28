// Accueil de la premiere visite et installation en application.
import { $ } from '../core/dom.js';
import { read, write } from '../core/store.js';
import { installed, embedded } from '../data/loader.js';
import { setMode } from '../body/modes.js';
import { startQuiz } from '../body/exercise.js';

export function welcome() {
  // Sans memoire locale, l'accueil ne doit pas revenir a chaque visite.
  let seen = '1';
  // Le tutoriel est propose une fois, meme a qui connaissait une version anterieure.
  try { seen = localStorage.getItem('anatomia.intro') && localStorage.getItem('anatomia.tutoriel'); } catch { /* stockage indisponible */ }
  if (seen) return;
  const dialog = $('intro');
  dialog.addEventListener('close', () => { write('anatomia.intro', 1); write('anatomia.tutoriel', read('anatomia.tutoriel', { vu: 1 })); });
  for (const door of dialog.querySelectorAll('[data-door]')) door.onclick = () => {
    dialog.close();
    if (door.dataset.door === 'organs') setMode('studio');
    else if (door.dataset.door === 'quiz') startQuiz('find');
  };
  dialog.showModal();
}

export function setupInstall() {
  if (installed || !('serviceWorker' in navigator) || !location.protocol.startsWith('http') || embedded('atlas')) return;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    $('btn-install').hidden = false;
    $('btn-install').onclick = async () => { await event.prompt(); $('btn-install').hidden = true; };
  });
}
