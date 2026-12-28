// Structures nommees : pieces seules et ensembles ("poumon droit" = plusieurs pieces).
import { app } from '../core/app.js';
import { female } from './sex.js';
import { fold } from '../core/text.js';
import { markConcepts, schoolConcept } from '../core/level.js';

export const concepts = [];
export const conceptByName = new Map();

export function buildConcepts(meta) {
  const seen = new Map();
  for (const g of meta.groups) seen.set(g.en, { ...g, els: g.els.slice() });
  meta.parts.forEach((p, i) => { if (!p.skip && !seen.has(p.en)) seen.set(p.en, { id: p.id, en: p.en, fr: p.fr, els: [i] }); });
  concepts.push(...[...seen.values()].filter(c => c.els.length).sort((a, b) => a.els.length - b.els.length));
  for (const c of concepts) { c.set = new Set(c.els); conceptByName.set(c.en, c); }
  markConcepts(concepts, conceptByName);
  for (const c of concepts) c.search = [fold(c.fr || ''), fold(c.plain || ''), fold(c.en)];
}

export function conceptOfPart(i) {
  const part = app.meta.parts[i];
  const known = conceptByName.get(part.en);
  return known ? schoolConcept(known, concepts) : { id: part.id, en: part.en, fr: part.fr, els: [i], set: new Set([i]) };
}

export function cardFor(concept) {
  // Sein, uterus, bassin : le corps feminin reprend les fiches de l'atelier (cle "female ...").
  const keys = c => [...(female ? [`female ${c.en}`] : []), c.en, c.en.replace(/\b(left|right)\b/, '*')];
  for (const k of keys(concept)) if (app.meta.cards[k]) return { text: app.meta.cards[k], of: null, key: k };
  // Sinon, la fiche du plus petit ensemble qui contient la structure.
  for (const parent of concepts) {
    if (parent.els.length <= concept.els.length || parent.els.length > 60) continue;
    if (!concept.els.every(i => parent.set.has(i))) continue;
    for (const k of keys(parent)) if (app.meta.cards[k]) return { text: app.meta.cards[k], of: parent };
  }
  return null;
}

// Fiche musculaire : les cotes partagent la meme ; certaines parties reprennent celle du muscle entier.
export function muscleFor(concept) {
  const base = concept.en.replace(/\b(left|right)\s+/i, '');
  const { list, index } = app.meta.muscles, at = index[base];
  if (at === undefined || !concept.els.every(i => app.meta.parts[i].layer === 1)) return null;
  return { ...list[at], shared: list[at].name !== base };
}

export const containing = concept => concepts.filter(c => c.els.length > concept.els.length && concept.els.every(i => c.set.has(i)));
export const contained = concept => concept.els.length > 1
  ? concepts.filter(c => c.els.length < concept.els.length && c.els.every(i => concept.set.has(i))).reverse() : [];
