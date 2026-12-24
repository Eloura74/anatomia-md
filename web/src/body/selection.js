// Selection, fiche de la structure et actions sur la selection.
import * as THREE from 'three';
import { app, state, initialState } from '../core/app.js';
import { female, PART_SOURCES, sourcesOf } from './sex.js';
import { $, el } from '../core/dom.js';
import { label } from '../core/text.js';
import { cardFor, containing, contained, muscleFor } from './concepts.js';
import { anatomyCard, anatomyNodes, hasDetails, measures, neighbours } from './fiche.js';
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
  const nodes = [list, source, el('p', 'Relevé et traduit automatiquement d’un ouvrage ancien, non relu par un professionnel de santé.', { className: 'meta' })];
  if (muscle.shared) nodes.unshift(el('p', `Fiche commune : ${muscle.title}`, { className: 'meta' }));
  return nodes;
}

// Regions et ensembles sans fiche propre : ce qu'ils reunissent, compte sur le modele.
const KINDS = [['peau et poils', 'peau et poils'], ['muscle', 'muscles'], ['os, cartilage ou ligament', 'os, cartilages et ligaments'],
  ['artère', 'artères'], ['veine', 'veines'], ['pièce du système nerveux', 'pièces du système nerveux'], ['organe', 'pièces d’organes'], ['autre', 'autres']];

function composition(concept) {
  const count = KINDS.map(() => 0);
  for (const i of concept.els) count[app.meta.parts[i].layer]++;
  const parts = count.flatMap((n, layer) => (n ? [`${n} ${KINDS[layer][n > 1 ? 1 : 0]}`] : []));
  return `Cet ensemble réunit ${concept.els.length} pièces du modèle : ${parts.join(', ')}. Touchez l'une d'elles, ci-dessous, pour lire sa fiche.`;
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
  $('name').textContent = label(concept);
  $('latin').textContent = concept.fr ? concept.en : 'nom français non disponible';
  const card = $('card');
  card.replaceChildren();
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
      else if (line.startsWith('Source')) source.append(line);
    }
    card.append(list, source, el('p', 'Fiche non relue par un professionnel de santé.', { className: 'meta' }));
    if (anatomy && completes && hasDetails(anatomy)) card.append(...anatomyNodes(anatomy, false));
  } else if (!muscle && !anatomy) {
    card.append(el('p', composition(concept)));
  }
  if (muscle) card.append(...(anatomy ? [el('h2', 'Le muscle')] : []), ...muscleBlock(muscle));
  const origins = [...new Set(concept.els.map(i => app.meta.parts[i].src))];
  for (const origin of origins) if (PART_SOURCES[origin]) card.append(el('p', PART_SOURCES[origin][1], { className: 'meta origin' }));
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
