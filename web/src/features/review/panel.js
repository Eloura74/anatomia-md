// Mode relecture : un anatomiste donne son avis sur les noms et les textes, puis exporte ses remarques.
// Rien n'est valide ni modifie dans l'application : les avis restent sur l'appareil jusqu'a l'export.
import { app } from '../../core/app.js';
import { $, el } from '../../core/dom.js';
import { label } from '../../core/text.js';
import { read, write } from '../../core/store.js';
import { toast } from '../../core/toast.js';
import { concepts, conceptByName, cardFor, muscleFor } from '../../body/concepts.js';
import { anatomyCard, anatomyText } from '../../body/fiche.js';
import { baseName as cardName } from '../../core/text.js';
import { choose, sheetExtensions } from '../../body/selection.js';
import { setMode } from '../../body/modes.js';
import { CARD_KEYS } from '../../organs/studio.js';
import { startPhysiology, onPhase } from '../physiology/player.js';
import { addCommands } from '../commands.js';
import { KINDS, VERDICTS, emptyReview, record, outdated, stats, toCSV, toJSON, fromJSON, merge } from './data.js';

const KEY = 'anatomia.review', ON = 'anatomia.review.on';
let review = read(KEY, emptyReview()), on = read(ON, false);
const redraw = [];

const baseName = en => en.replace(/\b(left|right)\s+/i, '');
const muscleText = m => ['origin', 'insertion', 'nerve', 'action', 'note'].map(f => m[f]).filter(Boolean).join(' | ');

function save() {
  if (!write(KEY, review)) toast('Ce navigateur ne garde pas les remarques : exportez-les avant de fermer.');
  updatePill();
}

// ---- Bloc d'avis sur un element
function box(title, key, shown) {
  const node = el('fieldset', null, { className: 'review' });
  node.dataset.key = key;
  const entry = review.entries[key], buttons = el('div', null, { className: 'row' });
  for (const [verdict, text] of Object.entries(VERDICTS)) {
    const button = el('button', text, { type: 'button' });
    button.dataset.verdict = verdict;
    button.setAttribute('aria-pressed', entry?.verdict === verdict);
    button.onclick = () => {
      const next = review.entries[key]?.verdict === verdict ? '' : verdict;
      record(review, key, shown, { verdict: next });
      for (const b of buttons.children) b.setAttribute('aria-pressed', b.dataset.verdict === next);
      node.querySelector('.old')?.remove();
      save();
    };
    buttons.append(button);
  }
  const comment = el('textarea', null, { rows: 2, maxLength: 4000, value: entry?.comment || '', placeholder: 'Correction proposée ou remarque' });
  comment.setAttribute('aria-label', `Remarque : ${title}`);
  comment.oninput = () => { record(review, key, shown, { comment: comment.value }); save(); };
  node.append(el('legend', title), buttons, comment);
  if (outdated(entry, shown)) node.append(el('p', 'Le texte a changé depuis votre avis : à revoir.', { className: 'old' }));
  return node;
}

// ---- Fiche d'une structure du corps
function sheetBoxes(concept) {
  if (!on || !concept || conceptByName.get(concept.en)?.id !== concept.id) return [];
  const out = [box('Ce nom français', `nom:${concept.en}`, concept.fr || '')];
  const muscle = muscleFor(concept), found = cardFor(concept), anatomy = anatomyCard(concept.en);
  if (anatomy) out.push(box('Cette fiche d’anatomie', `anatomie:${cardName(concept.en)}`, anatomyText(anatomy)));
  if (muscle) out.push(box('Cette fiche musculaire', `muscle:${muscle.name}`, muscleText(muscle)));
  if (found && !found.of) out.push(box('Cette fiche', `fiche:${found.key}`, found.text));
  return out;
}

// ---- Liste de tout ce qui peut etre relu, pour les comptes et « element suivant »
function inventory(kind) {
  const { meta, catalog } = app;
  const body = (concept, key, shown) => ({ key, shown, title: label(concept), open: async () => { await setMode('body'); choose(concept); } });
  if (kind === 'nom') {
    const names = [...meta.parts.map(p => p.en), ...concepts.map(c => c.en)];
    return [...new Set(names)].map(en => conceptByName.get(en)).filter(Boolean).map(c => body(c, `nom:${c.en}`, c.fr || ''));
  }
  if (kind === 'muscle') {
    return meta.muscles.list.flatMap(m => {
      const concept = conceptByName.get(m.name) || concepts.find(c => baseName(c.en) === m.name);
      return concept ? [body(concept, `muscle:${m.name}`, muscleText(m))] : [];
    });
  }
  if (kind === 'anatomie') {
    // Une entree par fiche, ouverte sur la premiere structure qui la porte.
    const first = new Map();
    for (const c of concepts) {
      const at = meta.anatomy.index[cardName(c.en)];
      if (at !== undefined && !first.has(at)) first.set(at, c);
    }
    return [...first].map(([at, c]) => body(c, `anatomie:${cardName(c.en)}`, anatomyText(meta.anatomy.list[at])));
  }
  if (kind === 'fiche') {
    return Object.entries(meta.cards).flatMap(([key, text]) => {
      const organ = Object.entries(CARD_KEYS).find(([, k]) => k === key.replace(/^(\*|right) /, ''))?.[0];
      const concept = conceptByName.get(key) || concepts.find(c => c.en === key.replace('*', 'right'));
      if (concept) return [body(concept, `fiche:${key}`, text)];
      return organ ? [{ key: `fiche:${key}`, shown: text, title: key, open: () => setMode('studio', organ) }] : [];
    });
  }
  if (kind === 'organe') {
    return catalog.organs.flatMap(o => o.parts.map(p => ({
      key: `organe:${o.id}/${p.id}`, shown: label(p), title: label(p),
      open: async () => { await setMode('studio'); await app.studio.restore({ o: o.id, s: p.id }); },
    })));
  }
  return meta.physiology.flatMap(s => s.phases.map((phase, i) => ({
    key: `physio:${s.id}/${phase.id}`, shown: phase.text, title: `${s.title} : ${phase.title}`, open: () => startPhysiology(s.id, i),
  }))); // les rubriques « Comprendre » et les questions sont dans le dossier Word (scripts/dossier-relecture.py)
}

const totals = () => Object.fromEntries(Object.keys(KINDS).map(kind => [kind, inventory(kind).length]));

async function next(kind) {
  const item = inventory(kind).find(i => !review.entries[i.key]?.verdict);
  if (!item) return toast('Tout est passé en revue dans cette catégorie.');
  $('review').close();
  await item.open();
  // La fiche ou le bloc d'avis peut etre plus bas que le haut du panneau.
  setTimeout(() => document.querySelector(`fieldset.review[data-key="${CSS.escape(item.key)}"]`)?.scrollIntoView({ block: 'nearest' }), 50);
}

// ---- Bilan
function updatePill() {
  const count = Object.values(review.entries).filter(e => e.verdict || e.comment).length;
  $('review-pill').hidden = !on;
  $('review-pill').textContent = `Relecture · ${count} avis`;
}

function openSummary() {
  $('review-name').value = review.reviewer.name;
  $('review-role').value = review.reviewer.role;
  const rows = stats(review, totals()).map(s => {
    const row = el('tr');
    row.append(el('th', s.title, { scope: 'row' }), el('td', `${s.done} / ${s.total}`), el('td', s.fix || ''), el('td', s.doubt || ''));
    return row;
  });
  $('review-stats').replaceChildren(...rows);
  const titles = new Map(Object.keys(KINDS).flatMap(kind => inventory(kind)).map(i => [i.key, i]));
  const remarks = Object.entries(review.entries).filter(([, e]) => e.verdict !== 'ok' || e.comment);
  $('review-list').replaceChildren(...remarks.slice(0, 200).map(([key, e]) => {
    const item = titles.get(key), line = el('li'), button = el('button', null, { type: 'button' });
    button.append(el('b', item?.title || key), el('span', [VERDICTS[e.verdict], e.comment].filter(Boolean).join(' : ')));
    button.onclick = async () => { if (!item) return; $('review').close(); await item.open(); };
    line.append(button);
    return line;
  }));
  if (!remarks.length) $('review-list').append(el('li', 'Aucune remarque pour le moment.', { className: 'meta' }));
  $('review').showModal();
}

function download(name, type, content) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  el('a', null, { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function exportAs(format) {
  if (!review.reviewer.name.trim()) { $('review-name').focus(); return toast('Indiquez d’abord votre nom : un avis anonyme ne vaut pas relecture.'); }
  const day = new Date().toISOString().slice(0, 10);
  if (format === 'csv') download(`relecture-anatomia-${day}.csv`, 'text/csv;charset=utf-8', toCSV(review));
  else download(`relecture-anatomia-${day}.json`, 'application/json', toJSON(review));
}

export function setReviewing(value) {
  on = value;
  write(ON, on);
  document.body.classList.toggle('reviewing', on);
  updatePill();
  for (const draw of redraw) draw();
}

export function bindReview() {
  // Corps : sous la fiche.
  let concept = null;
  const sheet = () => $('review-sheet').replaceChildren(...sheetBoxes(concept));
  sheetExtensions.push(c => { concept = c; sheet(); });
  // Organes : sous la structure choisie et sous la fiche de l'organe.
  let organ = null, part = null;
  const studio = () => {
    $('review-part').replaceChildren(...(on && organ && part ? [box('Ce nom français', `organe:${organ.id}/${part.id}`, label(part))] : []));
    const key = organ && CARD_KEYS[organ.id];
    const found = key && [key, `* ${key}`, `right ${key}`].find(k => app.meta.cards[k]);
    $('review-organ').replaceChildren(...(on && found ? [box('La fiche de cet organe', `fiche:${found}`, app.meta.cards[found])] : []));
  };
  app.studio.watch({ organ: o => { organ = o; part = null; studio(); }, part: p => { part = p; studio(); } });
  // Physiologie : sous le texte de la phase.
  let phase = null;
  const physio = () => $('review-phase').replaceChildren(...(on && phase ? [box('Ce texte', `physio:${phase.scenario}/${phase.id}`, phase.text)] : []));
  onPhase(p => { phase = p; physio(); });
  redraw.push(sheet, studio, physio);

  $('review-pill').onclick = openSummary;
  $('review-start').onclick = () => { $('help').close(); setReviewing(true); openSummary(); };
  $('review-stop').onclick = () => { $('review').close(); setReviewing(false); };
  $('review-close').onclick = () => $('review').close();
  $('review-name').oninput = e => { review.reviewer.name = e.target.value.slice(0, 120); save(); };
  $('review-role').oninput = e => { review.reviewer.role = e.target.value.slice(0, 160); save(); };
  $('review-next').onclick = () => next($('review-kind').value);
  $('review-kind').replaceChildren(...Object.entries(KINDS).map(([value, text]) => el('option', text, { value })));
  $('review-csv').onclick = () => exportAs('csv');
  $('review-json').onclick = () => exportAs('json');
  $('review-import').onclick = () => $('review-file').click();
  $('review-file').onchange = async e => {
    const [file] = e.target.files;
    e.target.value = '';
    if (!file) return;
    try {
      if (file.size > 8_000_000) throw new Error('trop grand');
      review = merge(review, fromJSON(await file.text()));
    } catch { return toast('Ce fichier n’est pas une relecture Anatomia MD.'); }
    save();
    for (const draw of redraw) draw();
    $('review').close();
    openSummary();
  };
  addCommands(() => [{ group: 'Réglage', title: on ? 'Bilan de la relecture' : 'Mode relecture (anatomiste)', keywords: 'valider corriger avis', run: () => { if (!on) setReviewing(true); openSummary(); } }]);
  setReviewing(on);
}
