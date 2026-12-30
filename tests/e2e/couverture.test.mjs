// Aucune structure selectionnable sans texte : chaque nom des deux corps, chaque piece et chaque atelier d'organe.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let t;
before(async () => { t = await session(); await t.load(); });
after(() => t.close());

const ready = () => t.page.waitForFunction(() => window.atlas?.studio && !window.atlas.viewer.loading);

// Noms du corps affiche dont la fiche n'est pas la leur (absente, ou celle d'un ensemble plus large).
const uncovered = () => t.page.evaluate(() => window.atlas.concepts.filter(c => {
  window.atlas.choose(c);
  const card = document.querySelector('#card');
  return !card.querySelector('.lead, dl.muscle, ul li') || card.textContent.includes('Fiche de l\'ensemble');
}).map(c => c.en));

test('corps masculin : chaque nom a sa fiche', async () => {
  await ready();
  assert.deepEqual(await uncovered(), []);
});

test('corps feminin : chaque nom a sa fiche', async () => {
  await t.page.evaluate(() => localStorage.setItem('anatomia.corps', 'f'));
  await t.page.reload();
  await ready();
  await t.page.evaluate(() => document.querySelector('dialog[open]')?.close());
  assert.deepEqual(await uncovered(), []);
});

test('organes : chaque atelier et chaque piece ont un texte', async () => {
  await t.page.click('#mode-studio');
  const ids = await t.page.evaluate(() => [...document.querySelectorAll('#organ-list button')].map(b => b.dataset.id));
  assert.ok(ids.length >= 15);
  const missing = [];
  for (const id of ids) {
    await t.page.evaluate(id => window.atlas.studio.open(id), id);
    missing.push(...await t.page.evaluate(() => {
      const { studio } = window.atlas, organ = studio.organ, out = [];
      if (!document.querySelector('#studio-card li, #studio-card .lead')) out.push(organ.id);
      organ.parts.forEach((part, i) => {
        studio.state.selection.clear();
        studio.pick(i);
        if (!document.querySelector('#picked-card .lead, #picked-card dl.muscle')) out.push(`${organ.id} : ${part.en}`);
      });
      return out;
    }));
  }
  assert.deepEqual(missing, []);
  assert.deepEqual(t.errors, []);
});
