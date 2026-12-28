// Relations d'une structure : os d'attache, nerf, muscles freres, mouvements. Elles viennent du texte des fiches
// musculaires (scripts/lib/muscle-links.mjs), jamais de la proximite des maillages.
import { app, state } from '../core/app.js';
import { female } from '../body/sex.js';
import { $, el } from '../core/dom.js';
import { baseName, label } from '../core/text.js';
import { concepts, conceptByName, muscleFor } from '../body/concepts.js';
import { choose, select, sheetExtensions, showSheet } from '../body/selection.js';
import { leaveModes, setMode } from '../body/modes.js';
import { remember } from '../body/visibility.js';
import { JOINTS, jointsOf } from './physiology/motion.js';
import { startPhysiology } from './physiology/player.js';
import { addCommands } from './commands.js';

const BONES = 2, MUSCLES = 1;
const sideOf = en => en.match(/\b(left|right)\b/)?.[1] || '';
const chip = c => el('button', label(c), { onclick: () => choose(c) });
let muscles = null; // concepts musculaires, avec le numero de leur fiche

export function allMuscles() {
  if (muscles) return muscles;
  const { index } = app.meta.muscles;
  muscles = concepts.flatMap(concept => {
    const card = index[baseName(concept.en)];
    return card !== undefined && muscleFor(concept) ? [{ concept, card, side: sideOf(concept.en) }] : [];
  });
  // Quand un muscle et ses chefs ont chacun leur fiche, les chefs suffisent.
  const single = muscles.filter(m => m.concept.els.length === 1);
  const covered = new Set(single.flatMap(m => m.concept.els));
  muscles = [...single, ...muscles.filter(m => m.concept.els.length > 1 && !m.concept.els.every(i => covered.has(i)))];
  return muscles;
}

const linksOf = card => app.meta.links[card];
const boneConcept = (base, side) => conceptByName.get(`${side} ${base}`) || conceptByName.get(base.replace(/ of foot$/, ` of ${side} foot`)) || conceptByName.get(base);
const matching = (test, side) => allMuscles().filter(m => linksOf(m.card) && test(linksOf(m.card)) && (!side || !m.side || m.side === side)).map(m => m.concept);
export const musclesOfNerve = (nerve, side) => matching(l => l.nerves.includes(nerve), side);
export const musclesOnBone = (base, side, end) => matching(l => l[end].includes(base), side);
export const cardOf = concept => app.meta.muscles.index[baseName(concept.en)];
export const linksFor = concept => (muscleFor(concept) ? linksOf(cardOf(concept)) : null);

// Montre un groupe de muscles sur le squelette.
export function showGroup(title, text, found) {
  leaveModes();
  remember();
  const els = found.flatMap(c => c.els);
  state.layers[MUSCLES] = 0;
  state.layers[BONES] = 0;
  state.isolated = new Set([...els, ...app.meta.parts.flatMap((p, i) => (p.layer === BONES ? [i] : []))]);
  for (const i of state.isolated) state.hidden.delete(i);
  state.context = false;
  state.reveal = false;
  select(els, null);
  $('welcome').hidden = true;
  $('relation').hidden = false;
  $('info').classList.add('open');
  $('relation-name').textContent = title;
  $('relation-text').textContent = text;
  $('relation-list').replaceChildren(...found.map(chip));
  $('info').scrollTop = 0;
  app.viewer.flyTo(app.viewer.visibleBox(i => state.selection.has(i)));
}

export function showNerve(nerve, side = '') {
  const found = musclesOfNerve(nerve, side);
  const plural = /^Nerfs/.test(nerve);
  showGroup(nerve, `${found.length} muscles de ce modèle ${plural ? 'les' : 'le'} citent dans leur fiche. ${plural ? 'Ces nerfs ne sont pas dessinés' : 'Ce nerf n’est pas dessiné'} : le modèle ne contient presque aucun nerf périphérique.`, found);
}

function row(title, nodes) {
  const box = el('div', null, { className: 'relation' }), chips = el('div', null, { className: 'chips' });
  chips.append(...nodes);
  box.append(el('h3', title), chips);
  return box;
}

function render(concept) {
  $('relation').hidden = true;
  const box = $('relations'), rows = [];
  box.hidden = true;
  if (!concept) return;
  const side = sideOf(concept.en), links = linksFor(concept), base = baseName(concept.en);
  if (links) {
    for (const [end, title] of [['origin', 'Naît sur'], ['insertion', 'Se termine sur']]) {
      const bones = links[end].map(b => boneConcept(b, side)).filter(Boolean);
      if (bones.length) rows.push(row(title, bones.map(chip)));
    }
    if (links.nerves.length) rows.push(row('Commandé par', links.nerves.map(n => el('button', `${n} : ${musclesOfNerve(n, side).length} muscles`, { onclick: () => showNerve(n, side) }))));
  }
  const joints = female ? [] : [...new Set(concept.els.slice(0, 12).flatMap(i => jointsOf(app.meta.parts[i].en.replace(/\bleft\b/, 'right'))))];
  if (joints.length) rows.push(row('Agit dans', joints.map(id => el('button', app.meta.physiology.find(p => p.id === id).title, { onclick: () => startPhysiology(id) }))));
  if (app.meta.parts[concept.els[0]].layer === BONES) {
    const starts = musclesOnBone(base, side, 'origin'), ends = musclesOnBone(base, side, 'insertion');
    const all = [...new Set([...starts, ...ends])];
    if (starts.length) rows.push(row('Origine de', starts.map(chip)));
    if (ends.length) rows.push(row('Terminaison de', ends.map(chip)));
    if (all.length > 1) rows.push(el('button', `Montrer ces ${all.length} muscles`, {
      className: 'wide', onclick: () => showGroup(label(concept), 'Muscles dont la fiche cite cet os comme attache.', all),
    }));
    const moves = female ? [] : Object.keys(JOINTS).filter(id => JOINTS[id].frame.test(concept.en.replace(/\bleft\b/, 'right')) && !/metacarpal|metatarsal|clavicle/.test(concept.en));
    if (moves.length) rows.push(row('Participe à', moves.map(id => el('button', app.meta.physiology.find(p => p.id === id).title, { onclick: () => startPhysiology(id) }))));
  }
  if (!rows.length) return;
  box.hidden = false;
  $('relations-list').replaceChildren(...rows);
}

export function bindRelations() {
  sheetExtensions.push(render);
  $('relation-close').onclick = () => { state.isolated = null; select([], null); };
  // Les nerfs les plus partages, comme porte d'entree.
  const nerves = [...new Set(app.meta.links.flatMap(l => l?.nerves || []))].map(n => [n, musclesOfNerve(n).length]).filter(([, n]) => n > 1);
  const open = nerve => async () => { await setMode('body'); showSheet(null); showNerve(nerve); };
  $('nerve-pick').replaceChildren(el('option', 'Muscles d’un nerf…', { value: '' }), ...nerves.map(([n, count]) => el('option', `${n} (${count})`, { value: n })));
  $('nerve-pick').hidden = !nerves.length;
  $('nerve-pick').onchange = e => { const nerve = e.target.value; e.target.value = ''; if (nerve) open(nerve)(); };
  addCommands(() => nerves.map(([n, count]) => ({ group: 'Relations', title: `${n} : ses ${count} muscles`, keywords: 'innervation', run: open(n) })));
}
