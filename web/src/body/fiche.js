// Fiche d'anatomie d'une structure et reperes mesures sur le modele 3D.
import { app } from '../core/app.js';
import { el } from '../core/dom.js';
import { baseName, label } from '../core/text.js';
import { conceptOfPart } from './concepts.js';

const BOOK = 'https://openstax.org/books/anatomy-and-physiology-2e/pages/';
const FIELDS = [['where', 'Situation'], ['role', 'Rôle'], ['marks', 'À repérer'], ['clinic', 'En clinique']];

export function anatomyCard(name) {
  const { list, index } = app.meta.anatomy, at = index[baseName(name)];
  return at === undefined ? null : list[at];
}

// Texte d'une fiche, pour la relecture et la lecture a voix haute.
export const anatomyText = card => [card.what, ...FIELDS.map(([field]) => card[field])].filter(Boolean).flat().join('\n');

const link = (text, href) => el('a', text, { href, target: '_blank', rel: 'noopener' });

export const hasDetails = card => FIELDS.some(([field]) => card[field]);

export function anatomyNodes(card, lead = true) {
  const nodes = lead ? [el('p', card.what.join(' '), { className: 'lead' })] : [el('h2', 'En complément')];
  const list = el('dl', null, { className: 'fiche' });
  for (const [field, title] of FIELDS) if (card[field]) list.append(el('dt', title), ...card[field].map(line => el('dd', line)));
  if (list.childElementCount) nodes.push(list);
  const source = el('p', null, { className: 'source' });
  if (card.book) source.append('D’après OpenStax, ', link(`Anatomy and Physiology 2e, § ${card.book[0]}`, BOOK + card.book[1]), ' (CC BY-NC-SA 4.0)');
  if (card.uberon) source.append(card.book ? ' et ' : 'D’après ', link(card.uberon.replace(':', ' '), `http://purl.obolibrary.org/obo/${card.uberon.replace(':', '_')}`), ' (ontologie Uberon, CC BY 3.0)');
  nodes.push(source, el('p', 'Rédigée par une IA à partir de ces sources, non relue par un professionnel de santé.', { className: 'meta' }));
  return nodes;
}

// Vascularisation, innervation et variations relevees pour cette structure, avec leur source.
const SUPPLIED = [['arteries', 'Artères'], ['veins', 'Veines'], ['nerves', 'Innervation'], ['variants', 'Variations']];
export function supplyNodes(name) {
  const card = app.meta.supplies?.find(c => (c.test ||= new RegExp(c.match)).test(name));
  if (!card) return [];
  const list = el('dl', null, { className: 'fiche supply' });
  for (const [field, title] of SUPPLIED) if (card[field]) list.append(el('dt', title), el('dd', card[field]));
  const source = el('p', 'D’après ', { className: 'source' });
  source.append(link(card.source, card.url));
  return [el('h2', 'Vaisseaux, nerfs, variations'), list, source, el('p', 'Relevé par une IA dans cette page, non relu par un professionnel de santé.', { className: 'meta' })];
}

// ---- Reperes mesures sur le maillage

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const REGIONS = { cervical: 'C', thoracic: 'T', lumbar: 'L' };
const spines = new WeakMap();

// Vertebres du modele affiche, de bas en haut.
function spine() {
  let list = spines.get(app.meta);
  if (list) return list;
  list = [];
  for (const { en, mesh } of app.meta.parts) {
    let found, level;
    if (en === 'atlas') level = 'C1';
    else if (en === 'axis') level = 'C2';
    else if ((found = en.match(/^(cervical|thoracic|lumbar) vertebra (\d+)$/))) level = REGIONS[found[1]] + found[2];
    else if ((found = en.match(/^(\w+) (cervical|thoracic|lumbar) vertebra$/))) level = REGIONS[found[2]] + (ORDINALS.indexOf(found[1]) + 1);
    if (level) list.push({ level, x: (mesh.min[0] + mesh.max[0]) / 2, y: (mesh.min[1] + mesh.max[1]) / 2 });
  }
  spines.set(app.meta, list.sort((a, b) => a.y - b.y));
  return list;
}

function boxOf(els) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const i of els) for (let a = 0; a < 3; a++) {
    min[a] = Math.min(min[a], app.meta.parts[i].mesh.min[a]);
    max[a] = Math.max(max[a], app.meta.parts[i].mesh.max[a]);
  }
  return { size: max.map((v, a) => v - min[a]), center: max.map((v, a) => (v + min[a]) / 2), min, max };
}

const cm = metres => {
  const value = metres * 100;
  return `${value.toLocaleString('fr-FR', { maximumFractionDigits: value < 10 ? 1 : 0 })} cm`;
};

// Vertebre en regard d'une hauteur, ou rien au-dessus et au-dessous de la colonne.
export function levelAt(y) {
  const column = spine();
  if (!column.length || y > column.at(-1).y + 0.01 || y < column[0].y - 0.01) return null;
  return column.reduce((best, v) => (Math.abs(v.y - y) < Math.abs(best.y - y) ? v : best)).level;
}

// En regard de quelles vertebres : seulement pour le cou et le tronc.
function level(concept, box) {
  const column = spine();
  if (!column.length || /vertebra|^atlas$|^axis$|disk/.test(concept.en) || box.size[1] > 0.7) return null;
  if (concept.els.every(i => app.meta.parts[i].layer === 0)) return null;
  const [x, y] = box.center, bottom = column[0], top = column.at(-1);
  if (Math.abs(x - bottom.x) > 0.12 || y > top.y + 0.02 || y < bottom.y - 0.02) return null;
  let found = column.filter(v => v.y >= box.min[1] - 0.004 && v.y <= box.max[1] + 0.004);
  if (!found.length) found = [column.reduce((best, v) => (Math.abs(v.y - y) < Math.abs(best.y - y) ? v : best))];
  const high = found.at(-1).level, low = found[0].level;
  return high === low ? `en regard de ${high}` : `de ${high} à ${low}`;
}

// Structures dont la surface touche presque celle de la structure choisie.
export function neighbours(concept, kept = 8) {
  if (!app.meta.near || concept.els.length > 40) return [];
  const own = new Set(concept.els), score = new Map();
  for (const i of concept.els) app.meta.near[i].forEach((j, rank) => {
    if (!own.has(j) && !app.meta.parts[j].skip) score.set(j, (score.get(j) || 0) + 10 - rank);
  });
  const found = new Map();
  for (const [j] of [...score].sort((a, b) => b[1] - a[1])) {
    const near = conceptOfPart(j);
    found.set(near.en, near);
    if (found.size === kept) break;
  }
  return [...found.values()];
}

const KINDS = [['élément de peau ou de poils', 'éléments de peau ou de poils'], ['muscle', 'muscles'], ['os, cartilage ou ligament', 'os, cartilages et ligaments'],
  ['artère', 'artères'], ['veine', 'veines'], ['pièce du système nerveux', 'pièces du système nerveux'], ['pièce d’organe', 'pièces d’organes'], ['autre', 'autres'], ['ligament ou pièce d’articulation', 'ligaments et pièces d’articulation'], ['groupe de nœuds lymphatiques', 'groupes de nœuds lymphatiques']];

// Ce que le modele range sous ce nom : un ensemble peut etre incomplet (le "genou" n'y compte que la patella).
function content(concept) {
  if (concept.els.length <= 4) return concept.els.map(i => label(app.meta.parts[i])).join(', ');
  const count = KINDS.map(() => 0);
  for (const i of concept.els) count[app.meta.parts[i].layer]++;
  return `${concept.els.length} pièces : ${count.flatMap((n, layer) => (n ? [`${n} ${KINDS[layer][n > 1 ? 1 : 0]}`] : [])).join(', ')}`;
}

export function measures(concept) {
  const box = boxOf(concept.els), [width, height, depth] = box.size;
  const own = concept.els.length === 1 && app.meta.parts[concept.els[0]].en === concept.en;
  const rows = own ? [] : [['Dans ce modèle', content(concept)]];
  rows.push([concept.els.length > 1 ? 'Étendue de l’ensemble' : 'Dimensions', `hauteur ${cm(height)}, largeur ${cm(width)}, profondeur ${cm(depth)}`]);
  const where = level(concept, box);
  if (where) rows.push(['Niveau vertébral', where]);
  return rows;
}
