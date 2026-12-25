// Quatre propositions pour « nommer » une structure du corps entier : la bonne et trois voisines plausibles.
import { app } from '../../core/app.js';
import { label, fold } from '../../core/text.js';
import { concepts, muscleFor } from '../../body/concepts.js';
import { identifyChoices, neighbours } from './quiz.js';

export const fourChoices = (answer, candidates) => identifyChoices(answer, neighbours(answer, candidates, fold), fold);

export function bodyChoices(concept) {
  const [first] = concept.els;
  const layer = app.meta.parts[first].layer, here = app.viewer.parts[first].center;
  const near = c => Math.min(...c.els.map(i => app.viewer.parts[i]?.center.distanceTo(here) ?? Infinity));
  // Meme systeme et meme nombre de pieces (une paire face a des paires) ; face a un muscle, rien que des muscles.
  const muscle = muscleFor(concept);
  return fourChoices(label(concept), concepts.filter(c => c.fr && c.els.length === concept.els.length && !c.els.includes(first)
    && c.els.every(i => app.meta.parts[i].layer === layer) && (!muscle || muscleFor(c)))
    .map(c => ({ name: label(c), distance: near(c) })));
}
