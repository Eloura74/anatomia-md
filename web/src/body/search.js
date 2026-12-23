// Recherche par nom francais ou anglais.
import { $, el } from '../core/dom.js';
import { fold, label, score } from '../core/text.js';
import { concepts } from './concepts.js';
import { choose } from './selection.js';

export function rank(query, limit = 40) {
  const q = fold(query.trim());
  if (!q) return [];
  const found = [];
  for (const c of concepts) {
    const best = Math.max(...c.search.map(n => score(n, q)));
    if (best) found.push([best, c]);
  }
  return found.sort((a, b) => b[0] - a[0] || label(a[1]).length - label(b[1]).length).slice(0, limit).map(r => r[1]);
}

let ranked = [], cursor = 0;
function search(query) {
  ranked = rank(query);
  cursor = 0;
  render(query.trim());
}
function render(query) {
  const list = $('results');
  list.hidden = !query;
  list.replaceChildren(...ranked.map((c, n) => {
    const item = el('li', null, { onmousedown: e => { e.preventDefault(); pick(n); } });
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', n === cursor);
    item.append(el('span', label(c)), el('small', c.fr ? c.en : ''));
    return item;
  }));
  if (query && !ranked.length) list.append(el('li', 'Aucune structure de ce nom dans ce modèle.'));
  list.children[cursor]?.scrollIntoView({ block: 'nearest' });
}
function pick(n) {
  const concept = ranked[n];
  if (!concept) return;
  $('results').hidden = true;
  $('q').value = label(concept);
  $('q').blur();
  choose(concept);
}

export function bindSearch() {
  const input = $('q');
  input.addEventListener('input', e => search(e.target.value));
  input.addEventListener('focus', e => e.target.select());
  input.addEventListener('blur', () => setTimeout(() => { $('results').hidden = true; }, 120));
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      cursor = Math.max(0, Math.min(ranked.length - 1, cursor + (e.key === 'ArrowDown' ? 1 : -1)));
      render(e.target.value.trim());
    } else if (e.key === 'Enter') pick(cursor);
    else if (e.key === 'Escape') { $('results').hidden = true; e.target.blur(); }
    e.stopPropagation();
  });
}
