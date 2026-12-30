import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const load = name => JSON.parse(readFileSync(new URL(`../../public/data/${name}.json`, import.meta.url)));
const male = load('atlas'), title = (l, en) => male.levels[l].cards[male.levels[l].index[en]]?.title;
const PRIVATE = /penis|testis|scrotum|epididymis|deferent duct|seminal vesicle|prostate|urethra|pubic|^skin$|eyebrows|head hairs/;

test('chaque pièce masculine a une explication, au collège comme en primaire (hors pièces non chargées)', () => {
  assert.deepEqual(male.parts.filter(p => !p.x && male.levels.college.index[p.en] === undefined).map(p => p.en), []);
  assert.deepEqual(male.parts.filter(p => !p.x && !PRIVATE.test(p.en) && !/iliotibial|intermediate tendon/.test(p.en) && male.levels.primaire.index[p.en] === undefined).map(p => p.en), []);
});
test('la bonne explication sur les cas pièges', () => {
  assert.equal(title('primaire', 'anterior papillary muscle of right ventricle'), 'Le cœur');
  assert.equal(title('college', 'intervertebral disk of third lumbar vertebra'), 'Les disques intervertébraux');
  assert.equal(title('college', 'optic chiasm'), 'Le cerveau');
  assert.equal(title('college', 'pulmonary vein'), 'Les veines');
  assert.equal(title('primaire', 'orbital part of right orbicularis oculi'), 'Les muscles du visage');
  assert.equal(title('primaire', 'right testis'), undefined);
});
test('primaire : phrases courtes, aucun mot réservé aux grands', () => {
  const { cards, animations } = male.levels.primaire, texts = [...cards.flatMap(c => [c.what, c.role, c.fact]), ...animations.flatMap(a => a.phases.map(p => p.text))].filter(Boolean);
  for (const text of texts) for (const phrase of text.split(/[.!?:]+/)) assert.ok(phrase.trim().split(/\s+/).length <= 22, `${phrase.trim().split(/\s+/).length} mots : ${phrase}`);
  const hard = /systole|diastole|péristalt|hormone|enzyme|insertion|innerv|fléchi|abduction|dioxygène|cortex|gyrus|sexe|pénis/i;
  assert.deepEqual(texts.filter(t => hard.test(t)), []);
});
test('questions : trois propositions différentes, la bonne n’est pas dans la question', () => {
  for (const level of Object.values(male.levels)) for (const { title: name, quiz } of level.cards || []) if (quiz) {
    assert.equal(new Set([quiz.right, ...quiz.wrong]).size, 3, name);
    assert.ok(!quiz.question.toLowerCase().includes(quiz.right.toLowerCase()), name);
  }
});
test('primaire : ni maladie, ni reproduction parmi les animations', () => {
  const ids = male.levels.primaire.animations.map(a => a.id);
  for (const id of ['infarctus', 'avc', 'fracture', 'ovocyte', 'embolie', 'asthme']) assert.ok(!ids.includes(id), id);
});
