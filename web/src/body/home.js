// Accueil : quatre entrees, une seule ouverte a la fois. Le choix est garde sur cet appareil.
import { $ } from '../core/dom.js';
import { read, write } from '../core/store.js';

const KEY = 'anatomia.accueil', tabs = () => [...$('home-tabs').children];

export function openHome(name) {
  const all = tabs(), chosen = all.find(t => t.dataset.home === name) || all[0];
  for (const tab of all) {
    const on = tab === chosen;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    $(tab.getAttribute('aria-controls')).hidden = !on;
  }
}
// Ouvre le groupe qui contient cet element (tutoriel, raccourcis).
export function revealHome(node) { const panel = node?.closest('#welcome [role="tabpanel"]'); if (panel) openHome(panel.id.replace('home-', '')); }

export function bindHome() {
  openHome(read(KEY, 'explorer'));
  for (const tab of tabs()) tab.onclick = () => { write(KEY, tab.dataset.home); openHome(tab.dataset.home); };
  $('home-tabs').onkeydown = e => {
    const all = tabs(), step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault(); e.stopPropagation();
    const next = all[(all.indexOf(document.activeElement) + step + all.length) % all.length];
    next.click(); next.focus();
  };
}
