// Relations et questions : ce qui est derive des fiches ne doit rien inventer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { muscles } from '../../scripts/lib/content.mjs';
import { muscleLinks } from '../../scripts/lib/muscle-links.mjs';
import { understanding } from '../../web/src/features/learn/questions.js';
import { answer, mastered, mistakes } from '../../web/src/features/learn/progress.js';

const cards = await muscles(), links = muscleLinks(cards);
const of = name => links[cards.index[name]];

test('relations : attaches et nerfs cites par la fiche', () => {
  assert.deepEqual(of('deltoid'), { nerves: ['Nerf axillaire'], origin: ['scapula', 'clavicle'], insertion: ['humerus'] });
  assert.deepEqual(of('flexor carpi ulnaris').insertion, ['pisiform', 'hamate', 'fifth metacarpal bone']);
});

test('relations : les faux amis ne passent pas', () => {
  assert.deepEqual(of('obturator internus').nerves, []);          // son nerf propre n'est pas le nerf obturateur
  assert.deepEqual(of('quadratus femoris').nerves, []);           // ni le nerf femoral
  assert.deepEqual(of('quadratus lumborum').insertion, []);       // la 12e cote n'est pas la 2e
  assert.deepEqual(of('pyramidalis').insertion, []);              // a mi-distance du pubis
});

test('questions : aucune proposition fausse n est vraie selon la fiche', () => {
  const nerves = [...new Set(links.flatMap(l => l?.nerves || []))], bones = [...new Set(links.flatMap(l => l?.insertion || []))];
  const items = cards.list.map((c, i) => ({ name: c.title || c.name, links: links[i], about: '' })).filter(i => i.links);
  const questions = understanding(items, { nerves, bones, boneName: b => b });
  assert.ok(questions.length > 150);
  for (const q of questions) {
    const truths = q.question.startsWith('Quel nerf') ? q.links.nerves : [...q.links.origin, ...q.links.insertion];
    assert.equal(new Set(q.options).size, 4);
    assert.deepEqual(q.options.filter(o => truths.includes(o)), [q.answer]);
  }
});

test('progression : trois bonnes reponses de suite pour maitriser, une erreur remet a zero', () => {
  let card;
  for (const right of [true, true, true]) card = answer(card, right, 1);
  assert.deepEqual(mastered({ a: card }), ['a']);
  card = answer(card, false, 2);
  assert.deepEqual([mastered({ a: card }), mistakes({ a: card })], [[], ['a']]);
});
