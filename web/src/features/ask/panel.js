// Poser une question : la reponse s'affiche en tete du panneau et se montre sur le modele.
import { state } from '../../core/app.js';
import { $, el } from '../../core/dom.js';
import { label } from '../../core/text.js';
import { setMode } from '../../body/modes.js';
import { choose, select, sheetExtensions } from '../../body/selection.js';
import { showGroup } from '../relations.js';
import { addCommands } from '../commands.js';
import { school } from '../../core/level.js';
import { onQuestion } from '../../body/search.js';
import { answer, answerable, EXAMPLES, looksAsked } from './answer.js';

let showing = false;
const chip = c => el('button', label(c), { onclick: () => choose(c) });

function render(question, found) {
  $('answer').hidden = false;
  $('answer-q').value = question;
  $('answer-title').textContent = found.title;
  const list = el('dl', null, { className: 'fiche' });
  for (const [title, text] of found.lines) list.append(...(title ? [el('dt', title)] : []), el('dd', text));
  $('answer-lines').replaceChildren(list);
  $('answer-note').textContent = found.note || '';
  $('answer-note').hidden = !found.note;
  const source = $('answer-source');
  source.replaceChildren(...found.sources.flatMap(([title, href], n) => [n ? ' ; ' : 'D’après ', el('a', title, { href, target: '_blank', rel: 'noopener' })]));
  source.hidden = !found.sources.length;
  $('answer-origin').hidden = school || (!found.concept && !found.group);
  $('answer-others').hidden = !found.others?.length;
  $('answer-others').replaceChildren(el('span', 'Vous pensiez à : '), ...(found.others || []).map(chip));
  $('info').classList.add('open');
  $('info').scrollTop = 0;
}

export async function ask(question) {
  const text = question.trim();
  if (!text) return null;
  await setMode('body');
  const found = answer(text);
  // Montrer d'abord, repondre ensuite : la selection referme la reponse precedente.
  showing = true;
  try {
    if (found.group?.length) { showGroup(found.title, '', found.group); $('relation').classList.add('answered'); }
    else if (found.concept) choose(found.concept);
    else { state.isolated = null; select([], null); }
  } finally { showing = false; }
  render(text, found);
  $('q').blur();
  return found;
}

const submit = input => e => { e.preventDefault(); ask(input.value).then(() => input.blur()); };

export function bindAsk() {
  // Toute autre selection referme la reponse.
  sheetExtensions.push(() => { if (!showing) $('answer').hidden = true; $('relation').classList.remove('answered'); });
  onQuestion({ test: looksAsked, run: ask });
  $('ask-form').onsubmit = submit($('ask-q'));
  $('answer-form').onsubmit = submit($('answer-q'));
  $('answer-close').onclick = () => { state.isolated = null; select([], null); };
  $('ask-examples').replaceChildren(...EXAMPLES.filter(answerable).slice(0, 4).map(q => el('button', q, { onclick: () => ask(q) })));
  addCommands(() => EXAMPLES.filter(answerable).map(q => ({ group: 'Question', title: q, keywords: 'demander question', run: () => ask(q) })));
}
