// Accueil de la premiere visite et installation en application.
import { $ } from '../core/dom.js';
import { read, write } from '../core/store.js';
import { desktop, embedded } from '../data/loader.js';
import { setMode } from '../body/modes.js';
import { startQuiz } from '../body/exercise.js';

export function welcome() {
  // Sans memoire locale, l'accueil ne doit pas revenir a chaque visite.
  let seen = '1';
  try { seen = localStorage.getItem('anatomia.intro'); } catch { /* stockage indisponible */ }
  if (seen) return;
  const dialog = $('intro');
  dialog.addEventListener('close', () => write('anatomia.intro', read('anatomia.intro', 1)));
  for (const door of dialog.querySelectorAll('[data-door]')) door.onclick = () => {
    dialog.close();
    if (door.dataset.door === 'organs') setMode('studio');
    else if (door.dataset.door === 'quiz') startQuiz('find');
  };
  dialog.showModal();
}

export function setupInstall() {
  if (desktop || !('serviceWorker' in navigator) || !location.protocol.startsWith('http') || embedded('atlas')) return;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    $('btn-install').hidden = false;
    $('btn-install').onclick = async () => { await event.prompt(); $('btn-install').hidden = true; };
  });
}
