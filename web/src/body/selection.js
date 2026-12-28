// Selection, fiche de la structure et actions sur la selection.
import * as THREE from 'three';
import { app, state, initialState } from '../core/app.js';
import { female, notesOf, PART_SOURCES, sourcesOf } from './sex.js';
import { $, el } from '../core/dom.js';
import { french, label, names } from '../core/text.js';
import { CREDIT, child, school, titleOf } from '../core/level.js';
import { cardFor, containing, contained, muscleFor } from './concepts.js';
import { anatomyCard, anatomyNodes, hasDetails, supplyNodes, measures, neighbours } from './fiche.js';
import { refresh, remember, frameSelection } from './visibility.js';
import { leaveModes, studioOf, syncClip } from './modes.js';

// Les fonctionnalites peuvent completer la fiche (notes, prononciation...) sans la modifier.
export const sheetExtensions = [];

const chip = c => el('button', label(c), { onclick: () => choose(c) });

const MUSCLE_FIELDS = [['origin', 'Origine'], ['insertion', 'Terminaison'], ['nerve', 'Innervation'], ['action', 'Action'], ['note', 'À noter']];

function muscleBlock(muscle) {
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

// Fiche d'un niveau scolaire. « Voir la fiche complète » (college) ouvre celle de l'universite, une fois.
let complete = null;
function schoolSheet(concept) {
  const { card } = concept, nodes = [];
  if (card) {
    const list = el('dl', null, { className: 'fiche ecole' });
    list.append(el('dt', 'À quoi ça sert ?'), el('dd', card.role));
    if (card.fact) list.append(el('dt', 'Le sais-tu ?'), el('dd', card.fact, { className: 'fact' }));
    nodes.push(el('p', card.what, { className: 'lead' }), list, el('p', CREDIT, { className: 'meta' }));
  } else nodes.push(el('p', 'Cet ensemble n’a pas encore d’explication à ce niveau. Touche une partie plus petite.', { className: 'lead' }));
  if (!child) nodes.push(el('button', 'Voir la fiche complète', { className: 'link', onclick: () => { complete = concept; showSheet(concept); } }));
  return nodes;
}

function showLandmarks(concept) {
  const list = $('measures');
  list.replaceChildren(...measures(concept).flatMap(([title, value]) => [el('dt', title), el('dd', value)]));
  const near = neighbours(concept);
  $('near').replaceChildren(...near.map(chip));
  $('near-block').hidden = !near.length;
  $('act-near').onclick = () => showNeighbours(concept, near);
}

// Isole la structure et ses voisines, la structure restant selectionnee.
function showNeighbours(concept, near) {
  leaveModes();
  remember();
  state.isolated = new Set([concept, ...near].flatMap(c => c.els));
  for (const i of state.isolated) {
    state.hidden.delete(i);
    if (state.layers[app.meta.parts[i].layer] !== 0) state.layers[app.meta.parts[i].layer] = 0;
  }
  state.context = false;
  state.reveal = false;
  state.isolatedQuiet = true;
  select(concept.els, concept);
  app.viewer.flyTo(app.viewer.visibleBox(i => state.isolated.has(i)));
}

export function showSheet(concept) {
  state.concept = concept;
  $('welcome').hidden = !!concept;
  $('sheet').hidden = !concept;
  $('info').classList.toggle('open', !!concept);
  for (const extend of sheetExtensions) extend(concept);
  if (!concept) return;
  const simple = school && complete !== concept;
  if (complete !== concept) complete = null;
  document.body.classList.toggle('simple', simple);
  $('name').textContent = simple ? titleOf(concept) || label(concept) : label(concept);
  // La voix lit toujours le nom francais ; la ligne du dessous donne le nom dans l'autre langue.
  $('name').dataset.fr = concept.fr ? french(concept) : '';
  $('latin').textContent = !concept.fr ? 'nom français non disponible' : names.en ? french(concept) : concept.en;
  const card = $('card');
  card.replaceChildren();
  if (simple) {
    $('name').dataset.fr = $('name').textContent;
    card.append(...schoolSheet(concept));
    $('act-studio').hidden = child || !studioOf(concept);
    $('info').scrollTop = 0;
    return;
  }
  const muscle = muscleFor(concept), anatomy = anatomyCard(concept.en);
  let found = cardFor(concept);
  // La fiche precise de la structure ou du muscle prime sur celle d'un ensemble plus large.
  if ((muscle || anatomy) && found?.of) found = null;
  // Quand une fiche detaillee existe deja, la fiche d'anatomie ne la complete que si elle apporte des rubriques.
  const completes = found && !found.of;
  if (anatomy && !completes) card.append(...anatomyNodes(anatomy));
  if (found) {
    if (found.of) card.append(el('p', `Fiche de l'ensemble : ${label(found.of)}`, { className: 'meta' }));
    const list = el('ul'), source = el('p', null, { className: 'source' });
    for (const line of found.text.split('\n')) {
      if (line.startsWith('•')) list.append(el('li', line.slice(1).trim()));
      else if (line.startsWith('http')) source.append(' · ', el('a', 'voir la page', { href: line, target: '_blank', rel: 'noopener' }));
      else if (line.startsWith('Source')) source.append(source.hasChildNodes() ? ' · ' : '', line);
    }
    card.append(list, source, el('p', 'Fiche non relue par un professionnel de santé.', { className: 'meta' }));
    if (anatomy && completes && hasDetails(anatomy)) card.append(...anatomyNodes(anatomy, false));
  }
  if (muscle) card.append(...(anatomy ? [el('h2', 'Le muscle')] : []), ...muscleBlock(muscle));
  card.append(...supplyNodes(concept.en));
  const origins = [...new Set(concept.els.map(i => app.meta.parts[i].src))];
  for (const origin of origins) if (PART_SOURCES[origin]) card.append(el('p', PART_SOURCES[origin][1], { className: 'meta origin' }));
  if (concept.els.length < 8) for (const text of notesOf(app.meta.parts, concept.els)) card.append(el('p', text, { className: 'meta origin' }));
  showLandmarks(concept);
  const parents = containing(concept).slice(0, 6);
  $('parents').replaceChildren(...parents.map(chip));
  $('parents-block').hidden = !parents.length;
  const children = contained(concept).slice(0, 30);
  $('children').replaceChildren(...children.map(chip));
  $('children-block').hidden = !children.length;
  const organ = studioOf(concept);
  $('act-studio').hidden = !organ;
  // Depuis le corps feminin, l'atelier n'a pour la plupart des organes qu'un modele masculin : le dire.
  const male = female && organ && app.catalog?.organs.find(o => o.id === organ)?.sex !== 'f';
  $('act-studio').textContent = male ? "Voir l'organe en détail (modèle masculin)" : "Voir l'organe en détail";
  $('ids').textContent = `${concept.id} · ${concept.els.length} pièce${concept.els.length > 1 ? 's' : ''} · ${sourcesOf(app.meta.parts, concept.els)}`;
  $('info').scrollTop = 0;
}

export function select(indices, concept) {
  state.selection = new Set(indices);
  state.isolatedQuiet = false;
  showSheet(concept);
  refresh();
}

// Choix par le nom : revele ce qui etait masque puis cadre la structure.
export function choose(concept) {
  leaveModes();
  remember();
  for (const i of concept.els) {
    state.hidden.delete(i);
    if (state.layers[app.meta.parts[i].layer] === 2) state.layers[app.meta.parts[i].layer] = 0;
  }
  if (state.isolated && !concept.els.every(i => state.isolated.has(i))) state.isolated = null;
  // Une structure cherchee par son nom peut etre interne : le reste devient translucide.
  state.reveal = true;
  select(concept.els, concept);
  frameSelection();
}

export function isolate() {
  if (!state.selection.size) return;
  remember();
  state.isolated = new Set(state.selection);
  for (const i of state.selection) {
    state.hidden.delete(i);
    if (state.layers[app.meta.parts[i].layer] !== 0) state.layers[app.meta.parts[i].layer] = 0;
  }
  state.context = false;
  state.reveal = false;
  state.isolatedQuiet = true;
  refresh();
  frameSelection();
}

export function hideSelection() {
  if (!state.selection.size) return;
  remember();
  for (const i of state.selection) state.hidden.add(i);
  select([], null);
}

export function toggleContext() {
  state.context = !(state.context || state.reveal);
  state.reveal = false;
  if (state.context) { remember(); state.isolated = null; }
  state.isolatedQuiet = false;
  refresh();
}

export function reset() {
  leaveModes();
  const { layers, hidden, isolated, context, reveal, explode, history, clip } = initialState();
  Object.assign(state, { layers, hidden, isolated, context, reveal, explode, history, clip });
  $('explode').value = 0;
  syncClip();
  select([], null);
  $('q').value = '';
  app.viewer.flyTo(app.viewer.visibleBox(), new THREE.Vector3(0, 0, 1));
}

export function bindSheet() {
  $('act-isolate').onclick = isolate;
  $('act-hide').onclick = hideSelection;
  $('act-context').onclick = toggleContext;
  $('act-focus').onclick = () => frameSelection();
  $('info-close').onclick = () => select([], null);
}
