// Repondre avec les fiches : chaque ligne d'une reponse est copiee d'une fiche ou mesuree sur le modele, jamais redigee ici.
import { app } from '../../core/app.js';
import { baseName, french, label } from '../../core/text.js';
import { cardFor, conceptByName, concepts, contained, muscleFor } from '../../body/concepts.js';
import { anatomyCard, measures, neighbours } from '../../body/fiche.js';
import { allMuscles, musclesOfNerve, musclesOnBone } from '../relations.js';
import { CREDIT, child, school } from '../../core/level.js';
import { movementTitle, movesIn, musclesMoving, parse, vocabulary } from './parse.js';

let words = null;
const nerveNames = () => [...new Set(app.meta.links.flatMap(l => l?.nerves || []))];
const prepared = () => words ||= { nerves: nerveNames(), ...vocabulary((school ? concepts.filter(c => c.card) : concepts).flatMap(c => [{ key: c.en, text: c.plain || c.fr }, ...(c.main ? [{ key: c.en, text: c.fr }] : [])]), nerveNames()) };

const FIELD = { nerves: 'Innervation', arteries: 'Artères', veins: 'Veines', variants: 'Variations', origin: 'Origine', insertion: 'Terminaison', role: 'Rôle', where: 'Situation', clinic: 'En clinique', what: 'Définition' };
const supplyOf = concept => app.meta.supplies?.find(c => (c.test ||= new RegExp(c.match)).test(concept.en));
const OPENSTAX = 'https://openstax.org/books/anatomy-and-physiology-2e/pages/';

// Le cote demande : « fémur » seul donne le droit, comme dans la recherche.
function sided(key, side) {
  const other = side === 'left' ? key.replace(/\bright\b/, 'left') : key.replace(/\bleft\b/, 'right');
  return conceptByName.get(other) || conceptByName.get(key);
}

// Fiches musculaires d'une structure : la sienne, ou celles de ses chefs quand le nom designe un ensemble.
function musclesIn(concept) {
  const own = muscleFor(concept);
  if (own) return [own];
  const found = new Map();
  if (concept.els.every(i => app.meta.parts[i].layer === 1) && concept.els.length <= 8) for (const c of contained(concept)) {
    const m = muscleFor(c);
    if (m) found.set(m.name, m);
  }
  return [...found.values()].slice(0, 4);
}

function sources(concept, used) {
  const list = [];
  if (used.has('muscle')) for (const m of musclesIn(concept).slice(0, 1)) list.push(['Gray, Anatomy of the Human Body, 1918', m.url]);
  const card = anatomyCard(concept.en), supply = supplyOf(concept);
  if (used.has('anatomy') && card?.book) list.push([`OpenStax, Anatomy and Physiology 2e, § ${card.book[0]}`, OPENSTAX + card.book[1]]);
  if (used.has('anatomy') && card?.uberon) list.push([card.uberon.replace(':', ' '), `http://purl.obolibrary.org/obo/${card.uberon.replace(':', '_')}`]);
  if (used.has('supply') && supply) list.push([supply.source, supply.url]);
  return list;
}

function linesOf(concept, intent) {
  const muscles = musclesIn(concept), anatomy = anatomyCard(concept.en), supply = supplyOf(concept), own = cardFor(concept), used = new Set(), lines = [];
  const fromMuscles = (field, title) => {
    for (const m of muscles) if (m[field]) { used.add('muscle'); lines.push([muscles.length > 1 ? `${title} · ${m.title}` : title, m[field]]); }
  };
  const fromSupply = field => { if (supply?.[field]) { used.add('supply'); lines.push([FIELD[field], supply[field]]); } };
  const fromAnatomy = (field, title = FIELD[field]) => { if (anatomy?.[field]) { used.add('anatomy'); lines.push([title, [].concat(anatomy[field]).join(' ')]); } };
  const measured = () => { const level = measures(concept).find(([title]) => title === 'Niveau vertébral'); if (level) lines.push(['Sur ce modèle', level[1]]); };
  if (intent === 'nerves') { fromMuscles('nerve', 'Innervation'); if (!lines.length) fromSupply('nerves'); }
  else if (['arteries', 'veins', 'variants'].includes(intent)) fromSupply(intent);
  else if (intent === 'origin' || intent === 'insertion') fromMuscles(intent, FIELD[intent]);
  else if (intent === 'attach') { fromMuscles('origin', 'Origine'); fromMuscles('insertion', 'Terminaison'); }
  else if (intent === 'role') { fromMuscles('action', 'Action'); fromAnatomy('role'); }
  else if (intent === 'where') { fromAnatomy('where'); if (!lines.length) fromAnatomy('what'); measured(); }
  else if (intent === 'clinic') fromAnatomy('clinic');
  else { fromAnatomy('what'); fromMuscles('action', 'Action'); fromAnatomy('role'); }
  // Fiche redigee en points : elle n'a pas de rubriques, on montre son debut pour les questions generales.
  if (!lines.length && ['what', 'role', 'where'].includes(intent) && own && !own.of) {
    const points = own.text.split('\n').filter(l => l.startsWith('•')).slice(0, 3).map(l => l.slice(1).trim());
    if (points.length) lines.push([intent === 'what' ? FIELD.what : 'Sur sa fiche', points.join(' ')]);
    const page = own.text.split('\n').find(l => l.startsWith('http')), named = own.text.split('\n').find(l => l.startsWith('Source'));
    return { lines, sources: page ? [[named?.replace(/^Sources? ?:? ?/, '') || 'Source de la fiche', page]] : [] };
  }
  return { lines, sources: sources(concept, used) };
}

const quotes = found => {
  const seen = new Map();
  for (const concept of found) { const m = muscleFor(concept); if (m && !seen.has(m.name)) seen.set(m.name, m); }
  return [...seen.values()];
};

// { title, lines: [[rubrique, texte]], note, sources, concept | group, others }
export function answer(question) {
  const found = school ? schoolAnswer(question) : fullAnswer(question);
  return found;
}

// Aux niveaux scolaires, la reponse vient des textes du niveau. Une question trop savante est dite telle.
function schoolAnswer(question) {
  const { nerves, ...vocab } = prepared(), asked = parse(question, vocab, nerves), { intent, side } = asked;
  if (intent === 'symptom') return fullAnswer(question);
  if (intent === 'unknown') return { title: 'Je n’ai pas reconnu cette partie du corps', lines: [['', 'Essaie avec un nom, par exemple « à quoi sert le cœur ? » ou « qui plie le coude ? ».']], sources: [] };
  if (intent === 'movement') {
    const list = allMuscles().filter(m => !m.side || m.side === side).map(m => ({ concept: m.concept, ...app.meta.muscles.list[m.card] }));
    const found = [...new Set(musclesMoving(list, asked.move, asked.place).map(m => m.concept))], all = [...new Set(found.map(c => c.card).filter(Boolean))];
    // Une fiche regroupe plusieurs muscles : on ne garde que celles dont le texte parle de ce mouvement.
    const told = all.filter(c => movesIn(c.role).some(([m, places]) => m === asked.move && (!asked.place || places.includes(asked.place)))), cards = told.length ? told : all;
    if (cards.length) return { title: movementTitle(asked.move, asked.place), group: found.filter(c => cards.includes(c.card)), lines: cards.map(c => [c.title, c.role]), note: CREDIT, sources: [] };
    return { title: movementTitle(asked.move, asked.place), lines: [['', 'Je n’ai pas d’explication pour ce mouvement à ce niveau.']], sources: [] };
  }
  if (intent === 'nerve') {
    if (child) return { title: asked.nerve, lines: [['', 'Un nerf porte les messages du cerveau vers les muscles. Celui-ci n’est pas dessiné ici.']], sources: [] };
    return fullAnswer(question);
  }
  const concept = sided(asked.key, side), { card } = concept;
  if (!card) return fullAnswer(question);
  const others = (asked.others || []).map(k => sided(k, side)).filter((c, n, all) => c?.card && c.card !== card && all.findIndex(o => o.card === c.card) === n);
  const lines = [['C’est quoi ?', card.what], ['À quoi ça sert ?', card.role], ...(card.fact ? [['Le sais-tu ?', card.fact]] : [])];
  if (intent === 'role') lines.splice(0, 1);
  if (!['what', 'role', 'where', 'near'].includes(intent)) lines.unshift(['', 'Ce détail n’est pas expliqué à ce niveau. Voici l’essentiel.']);
  return { title: card.title, concept, others, lines, note: CREDIT, sources: [] };
}

function fullAnswer(question) {
  const { nerves, ...vocab } = prepared(), asked = parse(question, vocab, nerves), { intent, side } = asked;
  const where = side === 'left' ? 'gauche' : 'droit';
  if (intent === 'symptom') return { title: 'Cette application ne répond pas aux questions de santé', lines: [['', 'Elle décrit l’anatomie ; elle ne pose pas de diagnostic et ne conseille aucun traitement. Pour une douleur ou une inquiétude, parlez-en à un médecin ; en cas d’urgence en France, appelez le 15 ou le 112.']], sources: [] };
  if (intent === 'nerve') {
    const found = musclesOfNerve(asked.nerve, side);
    return { title: `${asked.nerve} : ${found.length} muscles`, group: found, lines: quotes(found).map(m => [m.title, m.nerve]),
      note: `Côté ${where}. Muscles dont la fiche cite ce nerf ; il n’est pas dessiné dans le modèle, qui ne contient presque aucun nerf périphérique.`, sources: [] };
  }
  if (intent === 'movement') {
    const list = allMuscles().filter(m => !m.side || m.side === side).map(m => ({ concept: m.concept, ...app.meta.muscles.list[m.card] }));
    const found = [...new Set(musclesMoving(list, asked.move, asked.place).map(m => m.concept))], title = movementTitle(asked.move, asked.place);
    if (!found.length) return { title, lines: [['', 'Aucune fiche de cette version ne cite ce mouvement pour ce segment.']], sources: [] };
    return { title: `${title} — ${found.length} muscles`, group: found, lines: quotes(found).map(m => [m.title, m.action]),
      note: `Côté ${where}. Muscles dont la fiche cite ce mouvement : un muscle absent de la liste peut y participer aussi.`, sources: [] };
  }
  if (intent === 'unknown') return { title: 'Aucune structure reconnue dans cette question', lines: [['', 'Nommez un os, un muscle, un organe, un nerf ou un mouvement, par exemple « quel nerf commande le deltoïde ? ».']], sources: [] };

  const concept = sided(asked.key, side), others = (asked.others || []).map(k => sided(k, side)).filter((c, n, all) => c && c !== concept && all.indexOf(c) === n);
  const bone = concept.els.length === 1 && app.meta.parts[concept.els[0]].layer === 2, own = concept.en.match(/\b(left|right)\b/)?.[1] || '';
  if (bone && ['attach', 'origin', 'insertion', 'nerves'].includes(intent) && intent !== 'nerves') {
    const base = baseName(concept.en), ends = intent === 'attach' ? ['origin', 'insertion'] : [intent];
    const found = [...new Set(ends.flatMap(end => musclesOnBone(base, own, end)))];
    if (found.length) return { title: `${french(concept)} : ${found.length} muscles attachés`, concept, others, group: found, sources: [],
      lines: quotes(found).map(m => [m.title, ends.map(end => m[end]).filter(Boolean).join(' → ')]), note: 'Muscles dont la fiche cite cet os comme attache.' };
  }
  if (intent === 'near') {
    const near = neighbours(concept);
    if (near.length) return { title: `Autour de : ${label(concept)}`, concept, near, others, lines: [['Surfaces les plus proches sur ce modèle', near.map(label).join(', ')]], note: 'Mesuré sur le maillage 3D : valable pour ce modèle.', sources: [] };
  }
  const { lines, sources: from } = linesOf(concept, intent);
  const note = asked.absent ? 'Ce corps ne contient pas la structure que ce mot désigne d’habitude : voici celle dont le nom est le plus proche.' : '';
  if (lines.length) return { title: label(concept), concept, others, lines, note, sources: from };
  // Le nom est compris, mais la fiche n'a pas la rubrique : le dire, et montrer ce qu'elle contient.
  const known = linesOf(concept, 'what');
  return { title: label(concept), concept, others, missing: true, lines: [['', `Aucune fiche de cette version ne donne cette information${FIELD[intent] ? ` (${FIELD[intent].toLowerCase()})` : ''} pour cette structure.`], ...known.lines], note, sources: known.sources };
}

// Exemples proposes a l'accueil : seulement des questions auxquelles le corps affiche sait repondre.
const YOUNG = ['À quoi sert le cœur ?', 'Qui plie le coude ?', 'C’est quoi le diaphragme ?', 'Où est le foie ?'], TEEN = ['À quoi sert le pancréas ?', 'Qui fléchit le genou ?', 'Où est l’hippocampe ?', 'Quel est le rôle des valves du cœur ?'];
export const EXAMPLES = child ? YOUNG : school ? TEEN : ['Quels muscles innerve le nerf médian ?', 'Qui fléchit le genou ?', 'Quels muscles s’attachent sur la scapula ?', 'À quoi sert le pancréas ?', 'Qu’y a-t-il autour du rein gauche ?', 'Quelles artères irriguent le cœur ?'];
export const answerable = question => { const found = answer(question); return !!(found.concept || found.group?.length) && !found.missing; };
// Une phrase, et non un nom : la recherche propose alors de poser la question.
export const looksAsked = text => /\?|^\s*(?:qu|o[uù] |[aà] quoi|comment|c.est quoi|r[oô]le|nerf|origine|action|art[eè]res? d|muscles? (?:de|du|qui))/i.test(text) && text.trim().split(/\s+/).length > 1;
