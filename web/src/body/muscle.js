// Fiche d'un muscle, dans le corps entier et dans l'atelier.
import { app } from '../core/app.js';
import { el } from '../core/dom.js';

// Les cotes partagent la meme fiche ; certaines parties reprennent celle du muscle entier.
export function muscleNamed(name) {
  const base = name.replace(/\b(left|right)\s+/i, ''), { list, index } = app.meta.muscles, at = index[base];
  return at === undefined ? null : { ...list[at], shared: list[at].name !== base };
}

const MUSCLE_FIELDS = [['origin', 'Origine'], ['insertion', 'Terminaison'], ['nerve', 'Innervation'], ['action', 'Action'], ['note', 'À noter']];

export function muscleBlock(muscle) {
  const list = el('dl', null, { className: 'muscle' });
  for (const [field, title] of MUSCLE_FIELDS) if (muscle[field]) list.append(el('dt', title), el('dd', muscle[field]));
  const source = el('p', 'D’après H. Gray, Anatomy of the Human Body, 1918 (domaine public)', { className: 'source' });
  source.append(' · ', el('a', 'voir la page', { href: muscle.url, target: '_blank', rel: 'noopener' }));
  const nodes = [list, source];
  if (muscle.checks) {
    const fixed = el('p', 'Comparé par une IA, le 25/12/2026, à : ', { className: 'source' });
    muscle.checks.forEach(([title, url], i) => fixed.append(i ? ' ; ' : '', el('a', title, { href: url, target: '_blank', rel: 'noopener' })));
    nodes.push(fixed);
  }
  nodes.push(el('p', 'Relevé et traduit automatiquement d’un ouvrage ancien, non relu par un professionnel de santé.', { className: 'meta' }));
  if (muscle.shared) nodes.unshift(el('p', `Fiche commune : ${muscle.title}`, { className: 'meta' }));
  return nodes;
}
