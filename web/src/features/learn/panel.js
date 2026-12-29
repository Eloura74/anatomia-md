// Apprendre : parcours par region (decouvrir, voir bouger, reconnaitre, comprendre) et bilan personnel.
import { app, state, LAYERS } from '../../core/app.js';
import { female } from '../../body/sex.js';
import { $, el } from '../../core/dom.js';
import { label } from '../../core/text.js';
import { toast } from '../../core/toast.js';
import { cardFor, conceptByName, concepts, muscleFor } from '../../body/concepts.js';
import { anatomyCard } from '../../body/fiche.js';
import { setMode } from '../../body/modes.js';
import { choose } from '../../body/selection.js';
import { startTour } from '../../body/tours.js';
import { bodyHooks, startQuiz } from '../../body/exercise.js';
import { quiz } from '../quiz.js';
import { due, startRevision } from '../revision.js';
import { linksFor } from '../relations.js';
import { animations, startPhysiology, onPhysiologyEnd } from '../physiology/player.js';
import { openTab } from '../physiology/understand.js';
import { openSlices } from '../slices/panel.js';
import { addCommands } from '../commands.js';
import { forget, mastered, mistakes, noteAnswer, noteStage, onProgress, progress } from './progress.js';
import { bindSeance, renderSeance } from './seance.js';
import { child, mains, questionOf, school } from '../../core/level.js';
import { understanding } from './questions.js';

const STAGES = [['decouvrir', 'Découvrir'], ['bouger', 'Voir bouger'], ['reconnaitre', 'Reconnaître'], ['comprendre', 'Comprendre']];
let running = null; // { path, stage } de l'exercice en cours

// L'essentiel d'une fiche, dans ses propres mots.
function essentials(concept) {
  if (school && concept.card) return [['', concept.card.what], ['À quoi ça sert ?', concept.card.role], ...(concept.card.fact ? [['Le sais-tu ?', concept.card.fact]] : [])];
  const muscle = muscleFor(concept);
  if (muscle) return [['Origine', muscle.origin], ['Terminaison', muscle.insertion], ['Action', muscle.action]].filter(([, text]) => text);
  const own = cardFor(concept), anatomy = anatomyCard(concept.en);
  if (own && !own.of) return own.text.split('\n').filter(l => l.startsWith('•')).slice(0, 3).map(l => ['', l.slice(1).trim()]);
  return anatomy ? [['', anatomy.what.join(' ')], ...(anatomy.role || []).map(text => ['Rôle', text])] : [];
}

const structures = path => path.structures.map(n => conceptByName.get(n)).filter(Boolean);
const items = path => structures(path).map(concept => {
  const { origin, insertion, nerves } = linksFor(concept) || {};
  return {
    name: label(concept), ids: concept.set, group: app.meta.parts[concept.els[0]].layer, concept,
    links: nerves ? { origin, insertion, nerves } : null,
    about: muscleFor(concept) ? '' : essentials(concept)[0]?.[1] || '',
  };
});

const hooksFor = pool => ({
  ...bodyHooks,
  pool: () => pool,
  others: () => pool,
  ask(target) {
    for (const i of target.ids) { state.layers[app.meta.parts[i].layer] = 0; state.hidden.delete(i); }
    state.isolated = null;
    bodyHooks.ask(target, 'name');
  },
});

function questionsFor(path) {
  if (school) return items(path).map(questionOf).filter(Boolean);
  const all = app.meta.links.filter(Boolean);
  const boneName = base => {
    const part = conceptByName.get(`right ${base}`) || conceptByName.get(base) || conceptByName.get(base.replace(/ of foot$/, ' of right foot'));
    return part ? label(part).replace(/ droite?$|^Right /, '') : null;
  };
  const bones = [...new Set(all.flatMap(l => l.insertion))].filter(boneName);
  return understanding(items(path), { nerves: [...new Set(all.flatMap(l => l.nerves))], bones, boneName });
}

async function begin(path, stage, animation) {
  $('learn').close();
  await setMode('body');
  running = { path, stage };
  if (stage === 'decouvrir') {
    startTour({
      title: path.title, source: school ? 'Textes du niveau' : 'Textes des fiches, sources sur chaque fiche',
      steps: structures(path).map(c => ({ names: [c.en], heading: label(c), lines: essentials(c), text: essentials(c).map(([, t]) => t).join(' '), note: '' })),
      onEnd: () => { noteStage(path.id, stage); if (!child) open(); },
    });
  } else if (stage === 'bouger') await startPhysiology(animation);
  else if (stage === 'reconnaitre') startQuiz('name', hooksFor(items(path)));
  else startQuiz('know', hooksFor(questionsFor(path)));
}

function pathRow(path, done) {
  const row = el('li', null, { className: 'path' }), stages = el('div', null, { className: 'stages' });
  const count = STAGES.filter(([id]) => done[id]).length;
  for (const [id, name] of STAGES) {
    if (id === 'bouger' && path.animations.length > 1) {
      const pick = el('select', null, { onchange: e => begin(path, id, e.target.value) });
      pick.setAttribute('aria-label', `Voir bouger : ${path.title}`);
      pick.append(el('option', done[id] ? '✓ Voir bouger…' : 'Voir bouger…', { value: '' }), ...path.animations.map(a => el('option', app.meta.physiology.find(p => p.id === a).title, { value: a })));
      if (done[id]) pick.classList.add('done');
      stages.append(pick);
      continue;
    }
    const button = el('button', `${done[id] ? '✓ ' : ''}${name}`, { onclick: () => begin(path, id, path.animations[0]) });
    button.dataset.stage = id;
    if (done[id]) button.classList.add('done');
    stages.append(button);
  }
  row.dataset.path = path.id;
  row.append(el('h4', path.title), el('p', path.goal), stages, el('small', `${path.structures.length} structures · ${count} étape${count > 1 ? 's' : ''} sur ${STAGES.length}`));
  return row;
}

// ---- Revision ciblee : systeme, region, difficulte (nombre de propositions fausses)
const layerOf = concept => app.meta.parts[concept.els[0]].layer;
function regionOf(concept) {
  const all = concept.els.map(i => app.meta.parts[i].mesh), mid = a => (Math.min(...all.map(m => m.min[a])) + Math.max(...all.map(m => m.max[a]))) / 2, x = Math.abs(mid(0)), y = mid(1);
  // Reperes simples, en part de la taille du modele : valables pour un corps debout, bras le long du corps.
  const tall = regionOf.tall ||= Math.max(...app.meta.parts.map(p => p.mesh.max[1])), part = y / tall;
  if (part > 0.84) return 'haut';
  if (x > 0.105 * tall || (x > 0.085 * tall && part < 0.8 && part > 0.45)) return 'bras';
  return part < 0.47 ? 'jambe' : 'tronc';
}
function targets() {
  const layer = $('learn-system').value, region = $('learn-side').value;
  return (school ? mains(concepts) : concepts.filter(c => c.fr && c.els.length <= 4)).filter(c => layerOf(c) > 0 && (!layer || layerOf(c) === Number(layer)) && (!region || regionOf(c) === region))
    .map(concept => ({ name: label(concept), ids: concept.set, group: layerOf(concept), concept }));
}
async function drill(kind) {
  const pool = targets();
  if (pool.length < 4) return toast('Trop peu de structures pour ce choix : élargissez la région.');
  $('learn').close();
  await setMode('body');
  startQuiz(kind, { ...hooksFor(pool), wrong: Number($('learn-level').value), ask(target, asked) { for (const i of target.ids) { state.layers[app.meta.parts[i].layer] = 0; state.hidden.delete(i); } state.isolated = null; bodyHooks.ask(target, asked); } });
}
// Bilan par systeme : uniquement les reponses donnees sur cet appareil.
function stats(known) {
  const rows = LAYERS.map((layer, n) => {
    const cards = Object.entries(known).filter(([name]) => { const c = conceptByName.get(name); return c && layerOf(c) === n; }).map(([, card]) => card), good = cards.reduce((s, c) => s + c.good, 0), all = good + cards.reduce((s, c) => s + c.bad, 0);
    return all && { name: layer.name || layer[0], good, all, share: good / all };
  }).filter(Boolean);
  $('learn-stats').hidden = !rows.length;
  $('learn-stats').replaceChildren(el('h4', 'Mes résultats par système'), ...rows.map(({ name, good, all, share }) => { const row = el('div', null, { className: 'stat' }), bar = el('i'); bar.style.width = `${Math.round(share * 100)}%`; const track = el('span'); track.append(bar); row.append(el('b', name), track, el('small', `${good} sur ${all}`)); return row; }));
}
function caseRows(done) {
  const mine = new Set(animations().map(a => a.id));
  return app.meta.physiology.filter(p => p.quiz && mine.has(p.id)).map(({ id, title, quiz: list }) => {
    const row = el('li', null, { className: 'case-row' }), result = done[id], ask = async () => { $('learn').close(); await startPhysiology(id); openTab('questions'); };
    row.dataset.case = id;
    row.append(el('span', title), el('small', result ? `dernier essai : ${result.right} sur ${result.total}` : 'pas encore essayé'), el('button', 'Voir', { onclick: () => { $('learn').close(); startPhysiology(id); } }), el('button', `${list.length} questions`, { onclick: ask }));
    return row;
  });
}

function render() {
  const { structures: known, paths, cases } = progress();
  stats(known);
  renderSeance();
  $('learn-cases').replaceChildren(...caseRows(cases));
  $('learn-paths-title').hidden = !app.meta.paths.length;
  $('learn-paths').replaceChildren(...app.meta.paths.map(p => pathRow(p, paths[p.id] || {})));
  const good = mastered(known), bad = mistakes(known).map(n => conceptByName.get(n)).filter(Boolean).slice(0, 12), late = due().length;
  $('learn-summary').textContent = Object.keys(known).length
    ? `${Object.keys(known).length} structures travaillées, dont ${good.length} maîtrisée${good.length > 1 ? 's' : ''} (trois bonnes réponses de suite).`
    : 'Rien encore : commencez par « Découvrir ». Tout reste sur cet appareil.';
  $('learn-review').hidden = !late;
  $('learn-review').textContent = `Revoir ce qui est dû (${late})`;
  $('learn-mistakes-block').hidden = !bad.length;
  $('learn-mistakes').replaceChildren(...bad.map(c => el('button', label(c), { onclick: async () => { $('learn').close(); await setMode('body'); choose(c); } })));
  $('learn-forget').hidden = !Object.keys(known).length && !Object.keys(paths).length && !Object.keys(cases).length;
}

export function open() {
  render();
  if (!$('learn').open) $('learn').showModal();
}

export function bindLearn() {
  // Les parcours reprennent des structures que le corps feminin n'a pas toutes : ce corps n'a que la revision et les cas.
  $('learn-system').replaceChildren(el('option', 'Tous les systèmes', { value: '' }), ...LAYERS.map((layer, n) => el('option', layer.name || layer[0], { value: n })).slice(1, 7));
  $('learn-name').onclick = () => drill('name');
  $('learn-find').onclick = () => drill('find');
  $('learn-slices').onclick = () => { $('learn').close(); openSlices(); toast('Dans l’atlas de coupes, touchez « M’exercer sur cette coupe ».'); };
  bindSeance(hooksFor);
  // Aux niveaux scolaires, les parcours sont la premiere chose proposee.
  $('home-paths').hidden = !school || !app.meta.paths.length;
  if (school) $('home-paths-list').replaceChildren(...app.meta.paths.map(p => {
    const button = el('button', null, { onclick: () => begin(p, 'decouvrir') });
    button.append(el('span', p.title), el('small', `${p.structures.length} étapes`));
    return button;
  }));
  $('btn-learn').onclick = open;
  $('learn-review').onclick = async () => { $('learn').close(); await setMode('body'); startRevision(); };
  $('learn-forget').onclick = e => {
    const button = e.currentTarget;
    if (button.dataset.sure) { forget(); toast('Progression effacée.'); render(); }
    button.dataset.sure = button.dataset.sure ? '' : '1';
    button.textContent = button.dataset.sure ? 'Confirmer l’effacement' : 'Effacer ma progression';
  };
  quiz.onResult((target, right) => { if (target.concept) noteAnswer(target.concept.en, right); });
  quiz.onEnd(kind => {
    if (running && { reconnaitre: 'name', comprendre: 'know' }[running.stage] === kind) { noteStage(running.path.id, running.stage); running = null; }
  });
  onPhysiologyEnd(id => {
    if (running?.stage !== 'bouger' || !running.path.animations.includes(id)) return;
    noteStage(running.path.id, 'bouger');
    running = null;
  });
  onProgress(() => { if ($('learn').open) render(); });
  addCommands(() => [
    { group: 'Apprendre', title: 'Mes parcours et ma progression', keywords: 'apprentissage revision', run: open },
    ...app.meta.paths.map(p => ({ group: 'Apprendre', title: `Parcours : ${p.title}`, keywords: p.goal, run: () => begin(p, 'decouvrir') })),
  ]);
}
