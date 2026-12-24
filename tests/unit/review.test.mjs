// Mode relecture : les avis d'une personne sont gardes, exportes et relus sans surprise.
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyReview, record, outdated, stats, toCSV, toJSON, fromJSON, merge } from '../../web/src/features/review/data.js';

const at = day => `2026-12-${day}T10:00:00.000Z`;

test('un avis vide efface l entree, un texte modifie est signale', () => {
  const review = record(emptyReview(), 'nom:femur', 'fémur', { verdict: 'ok' }, at(20));
  assert.equal(outdated(review.entries['nom:femur'], 'fémur'), false);
  assert.equal(outdated(review.entries['nom:femur'], 'os fémoral'), true);
  record(review, 'nom:femur', 'fémur', { verdict: '' }, at(21));
  assert.deepEqual(review.entries, {});
});

test('les comptes ne prennent que les avis donnes', () => {
  const review = record(emptyReview(), 'muscle:soleus', 'texte', { verdict: 'fix' }, at(20));
  record(review, 'muscle:plantaris', 'texte', { comment: 'sans avis' }, at(20));
  const muscles = stats(review, { muscle: 205 }).find(s => s.kind === 'muscle');
  assert.deepEqual([muscles.done, muscles.total, muscles.fix], [1, 205, 1]);
});

test('le tableur ne peut pas executer une cellule et garde les separateurs', () => {
  const review = emptyReview();
  review.reviewer = { name: '=cmd', role: 'x;y' };
  record(review, 'nom:femur', 'fémur', { verdict: 'fix', comment: '+1 "essai"\nligne' }, at(20));
  const csv = toCSV(review);
  assert.ok(csv.startsWith('\uFEFFCatégorie;'));
  assert.match(csv, /;'=cmd;"x;y";2026-12-20/);
  assert.match(csv, /;"'\+1 ""essai""\nligne";/);
});

test('un fichier exporte se relit, un fichier etranger est refuse ou nettoye', () => {
  const review = record(emptyReview(), 'physio:coeur/ejection', 'texte', { verdict: 'doubt' }, at(20));
  assert.deepEqual(fromJSON(toJSON(review)).entries, review.entries);
  assert.throws(() => fromJSON('{"entries":{}}'));
  assert.throws(() => fromJSON('pas du json'));
  const dirty = fromJSON(JSON.stringify({ format: 'anatomia-relecture', entries: {
    'autre:x': { verdict: 'ok' }, 'nom:a': { verdict: '<img>', comment: 7 }, 'nom:b': null,
  } }));
  assert.deepEqual(Object.keys(dirty.entries), ['nom:a']);
  assert.deepEqual([dirty.entries['nom:a'].verdict, dirty.entries['nom:a'].comment], ['', '']);
});

test('reunir deux relectures garde l avis le plus recent', () => {
  const mine = record(emptyReview(), 'nom:a', 'a', { verdict: 'ok' }, at(22));
  const other = record(emptyReview(), 'nom:a', 'a', { verdict: 'fix' }, at(21));
  record(other, 'nom:b', 'b', { verdict: 'doubt' }, at(21));
  const out = merge(mine, other);
  assert.equal(out.entries['nom:a'].verdict, 'ok');
  assert.equal(out.entries['nom:b'].verdict, 'doubt');
});
