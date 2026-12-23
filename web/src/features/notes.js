// Favoris et notes personnelles sur les structures. Tout reste sur l'appareil.
import { $, el } from '../core/dom.js';
import { label } from '../core/text.js';
import { read, write } from '../core/store.js';
import { toast } from '../core/toast.js';
import { conceptByName } from '../body/concepts.js';
import { choose, sheetExtensions } from '../body/selection.js';
import { setMode } from '../body/modes.js';
import { addCommands } from './commands.js';

const KEY = 'anatomia.notes';
let current = null;
const all = () => read(KEY, {});

function save(name, change) {
  const notes = all();
  const entry = { ...notes[name], ...change };
  if (entry.favorite || entry.note) notes[name] = entry; else delete notes[name];
  if (!write(KEY, notes)) toast('Ce navigateur ne garde pas les notes.');
  renderList();
}

function onSheet(concept) {
  // Une selection de plusieurs pieces n'a pas de nom propre : rien a retenir.
  current = concept && conceptByName.get(concept.en)?.id === concept.id ? concept.en : null;
  $('notes').hidden = !current;
  if (!current) return;
  const entry = all()[current] || {};
  $('note-favorite').setAttribute('aria-pressed', !!entry.favorite);
  $('note-favorite').classList.toggle('on', !!entry.favorite);
  $('note-text').value = entry.note || '';
}

export function renderList() {
  const entries = Object.entries(all()).map(([name, entry]) => ({ concept: conceptByName.get(name), ...entry })).filter(e => e.concept);
  $('favorites-block').hidden = !entries.length;
  $('favorites').replaceChildren(...entries.map(e => el('button', `${e.favorite ? '★ ' : ''}${label(e.concept)}${e.note ? ' ✎' : ''}`, {
    title: e.note || '', onclick: () => choose(e.concept),
  })));
}

export function bindNotes() {
  sheetExtensions.push(onSheet);
  $('note-favorite').onclick = () => {
    const on = !all()[current]?.favorite;
    save(current, { favorite: on });
    $('note-favorite').classList.toggle('on', on);
    $('note-favorite').setAttribute('aria-pressed', on);
  };
  $('note-text').oninput = e => save(current, { note: e.target.value.slice(0, 2000) });
  renderList();
  addCommands(() => Object.entries(all()).filter(([name, e]) => e.favorite && conceptByName.has(name)).map(([name]) => ({
    group: 'Favori', title: label(conceptByName.get(name)), run: async () => { await setMode('body'); choose(conceptByName.get(name)); },
  })));
}
