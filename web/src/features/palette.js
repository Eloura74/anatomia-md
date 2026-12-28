// Palette de commandes : une seule saisie pour les structures, les organes et les actions.
import { $, el } from '../core/dom.js';
import { fold, label, score } from '../core/text.js';
import { setMode } from '../body/modes.js';
import { choose } from '../body/selection.js';
import { rank } from '../body/search.js';
import { child } from '../core/level.js';
import { looksAsked } from './ask/answer.js';
import { ask } from './ask/panel.js';
import { allCommands } from './commands.js';

let shown = [], cursor = 0;

function matches(query) {
  const commands = allCommands();
  const q = fold(query.trim());
  if (!q) return commands;
  const found = commands.map(c => [Math.max(score(fold(c.title), q), score(fold(`${c.group} ${c.keywords || ''} ${c.title}`), q) - 0.5), c])
    .filter(([value]) => value > 0).sort((a, b) => b[0] - a[0]).map(r => r[1]);
  const structures = rank(query, 8).map(c => ({ group: 'Structure', title: label(c), run: async () => { await setMode('body'); choose(c); } }));
  const asked = looksAsked(query) ? [{ group: 'Question', title: `Demander : ${query.trim()}`, run: () => ask(query) }] : [];
  return [...asked, ...found.slice(0, 20), ...structures];
}

function render() {
  const list = $('palette-list');
  list.replaceChildren(...shown.map((command, n) => {
    const item = el('li', null, { id: `palette-${n}`, onclick: () => run(n), onpointermove: () => { if (cursor !== n) { cursor = n; mark(); } } });
    item.setAttribute('role', 'option');
    item.append(el('span', command.title), el('small', command.group));
    return item;
  }));
  if (!shown.length) list.append(el('li', 'Rien de ce nom. Essayez un organe, un os ou une action.'));
  mark();
}
function mark() {
  [...$('palette-list').children].forEach((item, n) => item.setAttribute('aria-selected', n === cursor));
  $('palette-input').setAttribute('aria-activedescendant', `palette-${cursor}`);
  $('palette-list').children[cursor]?.scrollIntoView({ block: 'nearest' });
}
function run(n) {
  const command = shown[n];
  if (!command) return;
  $('palette').close();
  command.run();
}

export function openPalette() {
  if ($('palette').open || document.querySelector('dialog[open]')) return;
  $('palette-input').value = '';
  shown = matches('');
  cursor = 0;
  $('palette').showModal();
  render();
}

export function bindPalette() {
  const dialog = $('palette'), input = $('palette-input');
  input.addEventListener('input', () => { shown = matches(input.value); cursor = 0; render(); });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      cursor = (cursor + (e.key === 'ArrowDown' ? 1 : shown.length - 1)) % (shown.length || 1);
      mark();
    } else if (e.key === 'Enter') { e.preventDefault(); run(cursor); }
  });
  // Un clic sur le voile ferme la palette.
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  $('btn-commands').onclick = openPalette;
  window.addEventListener('keydown', e => {
    if (!child && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (dialog.open) dialog.close(); else openPalette();
    }
  });
}
