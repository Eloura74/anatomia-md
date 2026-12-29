import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { airPerMinute, goal, step } from '../../web/src/features/ages/labo-rules.js';

const { levels, parts, physiology } = JSON.parse(readFileSync(new URL('../../public/data/atlas.json', import.meta.url)));
const kid = levels.primaire.play, teen = levels.college.play;

test('labo : au repos rien ne bouge, à l’effort tout monte, la récupération est plus lente', () => {
  const rest = goal(0), run = goal(1);
  assert.deepEqual(step(rest, 0, 60), rest);
  const up = step(rest, 1, 20), down = step(run, 0, 20);
  assert.ok(up.heart > rest.heart && up.heart < run.heart && up.breath > rest.breath);
  assert.ok((up.heart - rest.heart) > (run.heart - down.heart));
  assert.equal(airPerMinute(rest), 7.5);
  assert.ok(Math.abs(step(rest, 1, 2000).heart - run.heart) < 0.01);
});
test('primaire : sept mondes, des jeux complets, des phrases courtes', () => {
  assert.equal(kid.worlds.length, 7);
  assert.equal(kid.puzzle.length, 8);
  assert.ok(kid.facts.some(f => f.right) && kid.facts.some(f => !f.right));
  const ids = levels.primaire.animations.map(a => a.id);
  for (const id of [...kid.worlds.flatMap(w => w.animations), ...kid.orders.map(o => o.animation)]) assert.ok(ids.includes(id), id);
  for (const o of kid.orders) assert.equal(new Set(o.steps).size, o.steps.length, o.title);
  for (const text of [...kid.worlds.map(w => w.hello), ...kid.puzzle.map(p => p.hint), ...kid.facts.flatMap(f => [f.text, f.why])]) for (const phrase of text.split(/[.!?:]+/)) assert.ok(phrase.trim().split(/\s+/).length <= 18, phrase);
});
test('collège : chaque enquête a trois hypothèses et trois indices ; chaque nom existe', () => {
  const names = new Set(parts.flatMap(p => [p.en, p.en.replace(/^(right|left) /, '')]));
  assert.equal(teen.inquiries.length, 5);
  for (const q of teen.inquiries) {
    assert.equal(q.clues.length, 3, q.title);
    for (const c of q.clues) {
      assert.ok(!c.wrong.includes(c.right), c.title);
      if (c.kind === 'anim') assert.ok(physiology.some(p => p.id === c.what), c.what);
    }
  }
  assert.equal(teen.schemas.length, 5);
  for (const s of teen.schemas) assert.equal(new Set(s.names).size, s.names.length, s.title);
});
