// Gestes propres aux applications mobiles : bouton retour d'Android, pages annexes lues sans quitter l'atlas.
import { $, el } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { call, listen, native, platform } from '../core/native.js';
import { inStudio, leaveModes, setMode } from '../body/modes.js';

const shown = id => { const node = $(id); return !!node && !node.hidden && node.getClientRects().length > 0; };

// Du plus proche au plus lointain : ce que « retour » referme. Renvoie faux quand il ne reste que l'accueil.
export function stepBack() {
  const dialogs = [...document.querySelectorAll('dialog[open]')];
  if (dialogs.length) { dialogs.at(-1).close(); return true; }
  for (const [id, close] of [['tuto', 'tuto-quit'], ['prefs', 'btn-look'], ['lesson', 'lesson-close'], ['physio', 'physio-quit']]) {
    if (shown(id) && $(close)) { $(close).click(); return true; }
  }
  if (document.querySelector('.pop:not([hidden])')) { leaveModes(); return true; }
  for (const id of ['info', 'systems']) if ($(id).classList.contains('open')) { $(id).classList.remove('open'); return true; }
  if (inStudio()) { setMode('body'); return true; }
  return false;
}

let warned = 0;
function back() {
  if (stepBack()) return;
  if (Date.now() - warned < 2500) return void call('App', 'minimizeApp').catch(() => {});
  warned = Date.now();
  toast('Appuyez encore une fois sur Retour pour quitter.');
}

// Une page locale remplacerait l'atlas, sans retour possible sur iPhone : elle s'ouvre dans une boite.
function read(href) {
  let box = $('reader');
  if (!box) {
    box = el('dialog', null, { id: 'reader' });
    const form = el('form', null, { method: 'dialog' });
    form.append(el('button', 'Fermer'));
    box.append(form, el('iframe', null, { title: 'Document' }));
    document.body.append(box);
  }
  box.querySelector('iframe').src = href;
  box.showModal();
}

export function bindNative() {
  if (!native) return;
  document.body.classList.add('native', platform);
  if (platform === 'android') listen('App', 'backButton', back);
  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[href]');
    if (!link || link.download) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || !/\.(html|txt)$/.test(url.pathname) || url.pathname.endsWith('/index.html')) return;
    event.preventDefault();
    read(link.href);
  });
}
