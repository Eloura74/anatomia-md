// Revision espacee : une structure manquee revient tout de suite, puis de plus en plus rarement
// a mesure qu'elle est reconnue (methode des boites de Leitner). Stockee sur l'appareil.
import { app, state } from '../core/app.js';
import { $ } from '../core/dom.js';
import { label } from '../core/text.js';
import { read, write } from '../core/store.js';
import { mains, school } from '../core/level.js';
import { conceptByName, concepts } from '../body/concepts.js';
import { bodyHooks, startQuiz } from '../body/exercise.js';
import { setMode } from '../body/modes.js';
import { quiz } from './quiz.js';
import { addCommands } from './commands.js';

const KEY = 'anatomia.revision';
const DAYS = [0, 1, 3, 7, 16, 35];
const DAY = 86_400_000;

const all = () => read(KEY, {});
export const due = (now = Date.now()) => Object.entries(all()).filter(([name, e]) => e.due <= now && conceptByName.has(name) && (!school || conceptByName.get(name).main)).map(([name]) => conceptByName.get(name));

export function record(concept, right, now = Date.now()) {
  const cards = all(), card = cards[concept.en];
  // Une structure reussie du premier coup n'a pas besoin d'etre revue.
  if (!card && right) return;
  const box = right ? card.box + 1 : 1;
  if (box >= DAYS.length) delete cards[concept.en];
  else cards[concept.en] = { box, due: now + (right ? DAYS[box] * DAY : 0) };
  write(KEY, cards);
  renderButton();
}

const item = c => ({ name: label(c), ids: c.set, group: app.meta.parts[c.els[0]].layer, concept: c });
const hooks = {
  ...bodyHooks,
  pool: () => due().map(item),
  // Les propositions fausses viennent de toutes les structures du meme systeme.
  others: () => (school ? mains(concepts) : concepts.filter(c => c.fr && c.els.length <= 4)).map(item),
  ask(target, kind) {
    for (const i of target.ids) {
      const layer = app.meta.parts[i].layer;
      if (state.layers[layer] === 2) state.layers[layer] = 0;
      state.hidden.delete(i);
    }
    state.isolated = null;
    bodyHooks.ask(target, kind);
  },
};

export function startRevision() {
  if (due().length) startQuiz('name', hooks);
}

export function renderButton() {
  const count = due().length;
  $('btn-revision').hidden = !count;
  $('btn-revision').textContent = `Revoir mes erreurs (${count})`;
}

export function bindRevision() {
  // Seuls les exercices sur le corps entier sont suivis : leurs structures ont un nom stable.
  quiz.onResult((target, right) => { if (target.concept) record(target.concept, right); });
  $('btn-revision').onclick = startRevision;
  renderButton();
  addCommands(() => due().length ? [{ group: 'Exercice', title: `Revoir mes erreurs (${due().length})`, keywords: 'revision', run: async () => { await setMode('body'); startRevision(); } }] : []);
}
