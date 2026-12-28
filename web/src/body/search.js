// Recherche par nom francais ou anglais.
import { $, el } from '../core/dom.js';
import { fold, label, score } from '../core/text.js';
import { mains, school } from '../core/level.js';
import { concepts, cardFor, muscleFor } from './concepts.js';
import { anatomyCard, anatomyText } from './fiche.js';
import { choose } from './selection.js';

export function rank(query, limit = 40) {
  const q = fold(query.trim());
  if (!q) return [];
  const found = [];
  // Aux niveaux scolaires, la recherche ne propose que les structures expliquees.
  for (const c of school ? mains(concepts) : concepts) {
    const best = Math.max(...c.search.map(n => score(n, q)));
    if (best) found.push([best, c]);
  }
  return found.sort((a, b) => b[0] - a[0] || label(a[1]).length - label(b[1]).length).slice(0, limit).map(r => r[1]);
}

// ---- Recherche dans le texte des fiches : « quelle structure parle d'insuline ? »
let texts = null;

// Un texte par fiche, rattache a la premiere structure qui le porte (la plus precise : les noms sont tries ainsi).
function index() {
  if (texts) return texts;
  const seen = new Set();
  texts = [];
  if (school) return texts = mains(concepts).map(concept => ({ concept, lines: [concept.card.what, concept.card.role, concept.card.fact].filter(Boolean).map(line => [line, ` ${fold(line).replace(/[^a-z0-9]+/g, ' ')}`]) }));
  for (const c of concepts) {
    const own = cardFor(c), anatomy = anatomyCard(c.en), muscle = muscleFor(c);
    const lines = [
      ...(anatomy ? anatomyText(anatomy).split('\n') : []),
      ...(own && !own.of ? own.text.split('\n').filter(l => l.startsWith('•')).map(l => l.slice(1).trim()) : []),
      ...(muscle ? ['origin', 'insertion', 'nerve', 'action', 'note'].map(k => muscle[k]).filter(Boolean) : []),
    ];
    const key = lines.join(' ');
    if (!key || seen.has(key)) continue;
    seen.add(key);
    texts.push({ concept: c, lines: lines.map(line => [line, ` ${fold(line).replace(/[^a-z0-9]+/g, ' ')}`]) });
  }
  return texts;
}

// Tous les mots, en debut de mot, dans la meme fiche ; la ligne montree est celle qui en reunit le plus.
export function searchCards(query, skip = new Set(), limit = 8) {
  const words = fold(query).split(/[^a-z0-9]+/).filter(w => w.length > 2);
  if (!words.length || words.join('').length < 4) return [];
  const found = [];
  for (const { concept, lines } of index()) {
    if (skip.has(concept.en) || !words.every(w => lines.some(([, folded]) => folded.includes(` ${w}`)))) continue;
    const scored = lines.map(([line, folded]) => [words.filter(w => folded.includes(` ${w}`)).length, line]);
    const [count, line] = scored.sort((a, b) => b[0] - a[0])[0];
    found.push({ concept, line, count });
  }
  return found.sort((a, b) => b.count - a.count || a.concept.els.length - b.concept.els.length).slice(0, limit);
}

// Une question ne se cherche pas, elle se pose : features/ask le branche ici.
let asker = null;
export const onQuestion = fn => { asker = fn; };

let ranked = [], snippets = [], cursor = 0, question = '';
function search(query) {
  const named = rank(query);
  const inText = searchCards(query, new Set(named.map(c => c.en)));
  ranked = [...named, ...inText.map(t => t.concept)];
  snippets = [...named.map(() => null), ...inText.map(t => t.line)];
  question = asker?.test(query) ? query.trim() : '';
  // Entree pose la question ; les structures trouvees restent dessous.
  if (question) { ranked.unshift(null); snippets.unshift(null); }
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
    if (!c) { item.className = 'question'; item.append(el('span', `Demander : ${question}`), el('small', 'Réponse tirée des fiches')); }
    else if (snippets[n]) {
      item.className = 'in-card';
      item.append(el('span', label(c)), el('small', snippets[n]));
    } else item.append(el('span', label(c)), el('small', c.fr && !school ? c.en : ''));
    return item;
  }));
  const first = snippets.findIndex(Boolean);
  if (first >= 0) list.children[first].before(el('li', 'Dans le texte des fiches', { className: 'head' }));
  if (query && !ranked.length) list.append(el('li', 'Aucune structure ni fiche ne contient ces mots.'));
  list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
}
function pick(n) {
  const concept = ranked[n];
  if (question && n === 0) { $('results').hidden = true; asker.run(question); return; }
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
