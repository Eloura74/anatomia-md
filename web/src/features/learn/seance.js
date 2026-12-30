// Seance du jour : dix questions choisies pour la personne. D'abord ce qui est du en revision, puis les erreurs, puis du nouveau.
import { app } from '../../core/app.js';
import { $ } from '../../core/dom.js';
import { label } from '../../core/text.js';
import { read, write } from '../../core/store.js';
import { toast } from '../../core/toast.js';
import { cardFor, conceptByName, concepts, muscleFor } from '../../body/concepts.js';
import { startQuiz } from '../../body/exercise.js';
import { anatomyCard } from '../../body/fiche.js';
import { setMode } from '../../body/modes.js';
import { addCommands } from '../commands.js';
import { quiz } from '../quiz.js';
import { due } from '../revision.js';
import { mains, questionOf, school } from '../../core/level.js';
import { compose, dayOf, mix, streak } from './seance-rules.js';
import { mistakes, progress } from './progress.js';

const KEY = 'anatomia.seances', KEPT = 400;
const layerOf = c => app.meta.parts[c.els[0]].layer;
const askable = c => c.fr && c.els.length <= 2 && layerOf(c) > 0 && layerOf(c) !== 7 && (muscleFor(c) || anatomyCard(c.en) || cardFor(c)?.of === null);
const item = c => ({ name: label(c), ids: c.set, group: layerOf(c), concept: c, seance: true });
let running = null;

function pool() {
  const known = progress().structures, day = dayOf(new Date());
  return compose({
    late: due().filter(c => !school || c.main), wrong: mistakes(known).map(n => conceptByName.get(n)).filter(c => c && (!school || c.main)),
    // Les deux cotes d'une meme structure ne comptent qu'une fois.
    fresh: (school ? mains(concepts) : concepts.filter(c => askable(c) && !/\bleft\b/.test(c.en))).filter(c => !known[c.en]).map(c => Object.assign(c, { layer: layerOf(c) })),
    seed: mix(day, 2166136261),
  });
}

export async function startSeance(hooksFor) {
  $('learn').close();
  await setMode('body');
  // Aux niveaux scolaires, une question sur deux porte sur le role de la structure.
  const items = pool().map(item).map((it, n) => (school && n % 2 && questionOf(it)) || it);
  if (!items.length) return toast('Rien à proposer aujourd’hui.');
  const every = (school ? mains(concepts) : concepts.filter(c => c.fr && c.els.length <= 4)).filter(c => layerOf(c) > 0).map(item);
  running = { right: 0, total: items.length };
  startQuiz('name', { ...hooksFor(items), others: () => every });
}

export function renderSeance() {
  const { days = {} } = read(KEY, {}), today = days[dayOf(new Date())], count = streak(days);
  const series = count ? `${count} jour${count > 1 ? 's' : ''} de suite` : '';
  for (const id of ['btn-seance', 'learn-seance']) $(id).textContent = today ? 'Refaire une séance' : 'Séance du jour';
  $('learn-seance-text').textContent = today ? `Faite aujourd’hui : ${today.right} sur ${today.total}. ${series}.` : `Dix questions : vos révisions dues, vos erreurs, puis des structures nouvelles.${series ? ` Série en cours : ${series}.` : ''}`;
}

export function bindSeance(hooksFor) {
  const run = () => startSeance(hooksFor);
  $('btn-seance').onclick = $('learn-seance').onclick = run;
  quiz.onResult((target, right) => { if (!target.seance) running = null; else if (running && right) running.right++; });
  quiz.onEnd(() => {
    if (!running) return;
    const { days = {} } = read(KEY, {}), day = dayOf(new Date()), old = days[day];
    days[day] = old && old.right / old.total >= running.right / running.total ? old : running;
    running = null;
    write(KEY, { days: Object.fromEntries(Object.entries(days).sort().slice(-KEPT)) });
    renderSeance();
    toast(`Séance terminée. ${streak(days)} jour${streak(days) > 1 ? 's' : ''} de suite.`);
  });
  renderSeance();
  addCommands(() => [{ group: 'Apprendre', title: 'Séance du jour', keywords: 'dix questions quotidien revision', run }]);
}
