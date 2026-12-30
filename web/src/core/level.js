// Niveau scolaire : memes modeles, autres textes. Le choix est lu au demarrage ; en changer recharge la page.
import { baseName } from './text.js';

export const LEVELS = { primaire: 'Primaire', college: 'Collège', lycee: 'Lycée', universite: 'Université' };
const stored = () => { try { return JSON.parse(localStorage.getItem('anatomia.prefs'))?.level; } catch { return null; } };
export const level = LEVELS[stored()] ? stored() : 'universite';
// Explications reecrites (primaire, college). Le lycee lit les fiches completes, avec ses propres laboratoires.
export const school = level === 'primaire' || level === 'college';
export const active = level === 'college' || level === 'lycee'; // activites a gauche de l'ecran
export const child = level === 'primaire';

// Jamais chargees en primaire : la peau (le modele est nu) et l'appareil genital.
const PRIVATE = /penis|testis|scrotum|epididymis|deferent duct|seminal vesicle|prostate|urethra|pubic|^skin$/;
const CHILD_STEPS = new Set(['tourner', 'zoomer', 'choisir', 'fiche', 'ecouter', 'chercher', 'demander', 'systemes', 'couper', 'lentille', 'eclater', 'dissequer', 'mouvement', 'voyage', 'seance', 'parcours', 'exercice']);

let own = null; // { cards, index, organs }

// College : l'appareil genital n'apparait que si on le cherche ; il est au programme, pas sur l'ecran d'accueil.
export const discreet = new Set();

export function applyLevel(meta) {
  if (!school) return;
  // Le complement (ligaments, nerfs des membres, noeuds lymphatiques...) depasse ces niveaux : il n'y est pas charge.
  for (const part of meta.parts) if (part.x) part.skip = true;
  delete meta.files[8]; delete meta.files[9];
  meta.groups = meta.groups.filter(g => !g.x);
  if (!child) meta.parts.forEach((p, i) => { if (p.layer === 6 && PRIVATE.test(p.en)) discreet.add(i); });
  own = meta.levels[level];
  const known = new Map(meta.physiology.map(p => [p.id, p]));
  meta.physiology = own.animations.map(a => {
    const base = known.get(a.id);
    return { ...base, title: a.title, facts: a.facts, quiz: a.quiz, source: `Adapté pour le ${LEVELS[level].toLowerCase()} d’après ${base.source}`, phases: base.phases.map((p, i) => ({ ...p, ...a.phases[i], source: undefined })) };
  });
  meta.paths = own.paths;
  if (!child) return;
  meta.tours = [];
  delete meta.files[0];
  delete meta.files[7];
  for (const part of meta.parts) if (part.layer === 0 || part.layer === 7 || PRIVATE.test(part.en)) part.skip = true;
  const kept = i => !meta.parts[i].skip;
  meta.groups = meta.groups.map(g => ({ ...g, els: g.els.filter(kept) })).filter(g => g.els.length && !PRIVATE.test(g.en) && !/genital|perineum/.test(g.en));
  meta.tutorial = meta.tutorial.map(c => ({ ...c, steps: c.steps.filter(s => CHILD_STEPS.has(s.id)) })).filter(c => c.steps.length);
}

// Prepare les structures : fiche, titre du niveau, et celle qui represente la fiche dans les listes et les exercices.
export function markConcepts(concepts, byName) {
  if (!school) return;
  for (const c of concepts) {
    const at = own.index[c.en];
    c.card = at === undefined ? null : own.cards[at];
    c.exact = !!c.card?.names.includes(baseName(c.en));
  }
  for (const card of own.cards) {
    const main = card.names.map(n => byName.get(n) || byName.get(`right ${n}`)).find(Boolean) || concepts.find(c => c.card === card);
    if (!main) continue;
    Object.assign(main, { main: true, plain: main.fr, fr: card.title.replace(/^./, s => s.toLowerCase()) });
  }
}
// Toucher un petit os de la main choisit « les os de la main » : la structure que la fiche du niveau explique.
export function schoolConcept(concept, concepts) {
  if (!school || !concept.card || concept.exact) return concept;
  return concepts.find(c => c.card === concept.card && c.exact && concept.els.every(i => c.set.has(i))) || concept;
}
export const mains = concepts => concepts.filter(c => c.main);
export const titleOf = concept => (school && concept.card ? concept.card.title : null);
export const organCard = en => (school && own.organs[en] !== undefined ? own.cards[own.organs[en]] : null);
// Question ecrite pour la fiche, au format des exercices.
export function questionOf(target) {
  const quiz = target.concept.card?.quiz;
  return quiz ? { ...target, question: quiz.question, answer: quiz.right, options: [quiz.right, ...quiz.wrong].map(o => [Math.random(), o]).sort((a, b) => a[0] - b[0]).map(o => o[1]) } : null;
}
export const CREDIT = 'Écrit par une IA pour ce niveau, à partir des fiches de l’application. Pas encore relu par un enseignant ni par un professionnel de santé.';
