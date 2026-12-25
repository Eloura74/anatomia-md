import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanExam, createExam, matches, toCsv } from '../../shared/exam.mjs';

const view = { m: 'c', l: '00000000', cam: '0,0,1,0,0,0' };
const sample = () => ({
  title: 'Contrôle', minutes: 10, female: false,
  questions: [
    { type: 'find3d', prompt: 'Cliquez sur : foie', view, els: [4, 5], target: 'foie', points: 2 },
    { type: 'name3d', prompt: 'Nommez', view, els: [9], mode: 'typed', accept: ['rein droit'], target: 'rein droit' },
    { type: 'qcm', prompt: 'Combien ?', choices: ['7', '12'], correct: 0 },
  ],
});
const ID = 'abcdefgh1234';

test('un sujet incomplet ou malforme est ecarte question par question', () => {
  const exam = cleanExam({ questions: [{ type: 'qcm', prompt: 'x', choices: ['a'], correct: 0 }, { type: 'inconnu', prompt: 'y' },
    { type: 'find3d', prompt: 'z', view: { m: 'o' }, els: [1] }, ...sample().questions] });
  assert.equal(exam.questions.length, 3);
  assert.equal(createExam({ questions: [] }), null);
});

test('reponse tapee : accents, articles et cote', () => {
  assert.equal(matches('Le Rein droit', ['rein droit']), true);
  assert.equal(matches('rein', ['rein droit']), true);
  assert.equal(matches('rein gauche', ['rein droit']), false);
  assert.equal(matches('foie gauche', ['foie']), false);
  assert.equal(matches('soleaire', ['muscle soléaire']), true);
  assert.equal(matches('œsophage', ['Oesophage']), true);
  assert.equal(matches('', ['foie']), false);
});

test('l eleve ne recoit ni les bonnes reponses ni les pieces a localiser', () => {
  const session = createExam(sample());
  assert.equal(session.studentView(ID).questions, undefined);
  assert.equal(session.join(ID, 'Ana'), true);
  const [find, name, qcm] = session.studentView(ID).questions;
  for (const q of [find, name, qcm]) for (const secret of ['correct', 'accept', 'target']) assert.equal(q[secret], undefined, secret);
  assert.equal(find.els, undefined);
  assert.deepEqual(name.els, [9]); // la structure a nommer doit pouvoir etre montree
});

test('correction, correction manuelle, publication et fin du temps', () => {
  let time = 1000;
  const session = createExam(sample(), { now: () => time });
  session.join(ID, '=HYPERLINK("x")');
  assert.equal(session.answer(ID, 0, { part: 5, name: 'foie' }), true);
  assert.equal(session.answer(ID, 1, { text: 'rien' }), true);
  assert.equal(session.answer(ID, 2, { choice: 7 }), false);
  assert.equal(session.answer(ID, 2, { choice: 0 }), true);
  assert.equal(session.answer('inconnu12345', 2, { choice: 0 }), false);
  let [copy] = session.teacherView().students;
  assert.deepEqual([copy.points, copy.total, copy.note], [3, 4, 15]);
  session.override(ID, 1, true);
  [copy] = session.teacherView().students;
  assert.equal(copy.note, 20);
  assert.equal(session.studentView(ID).result, undefined);
  time += 11 * 60_000;
  assert.equal(session.answer(ID, 2, { choice: 1 }), false);
  assert.equal(session.teacherView().open, false);
  session.release();
  assert.equal(session.studentView(ID).result.note, 20);
  const csv = toCsv(session.teacherView());
  assert.ok(csv.startsWith('\uFEFFNom;'));
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")";20;4;4;3;non`), csv);
});

test('une copie rendue ne change plus', () => {
  const session = createExam(sample());
  session.join(ID, 'Ana');
  session.away(ID);
  assert.equal(session.submit(ID), true);
  assert.equal(session.answer(ID, 2, { choice: 0 }), false);
  assert.equal(session.teacherView().students[0].away, 1);
});
