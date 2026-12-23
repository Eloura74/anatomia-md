// Contenu : copies a jour, corrections appliquees, visites et fiches exploitables.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PATHS } from '../../scripts/lib/paths.mjs';
import { cards, correct, tours } from '../../scripts/lib/content.mjs';

const json = async file => JSON.parse(await readFile(file, 'utf8'));
const load = async () => [await json(path.join(PATHS.body, 'atlas.json')), await json(path.join(PATHS.organs, 'organs.json'))];

test('la copie Unreal du lexique est a jour (sinon : npm run sync:unreal)', async () => {
  for (const name of ['fiches_fr.txt', 'noms_fr.tsv', 'organes_fr.tsv', 'visites_fr.txt']) {
    assert.equal(await readFile(path.join(PATHS.unrealLexique, name), 'utf8'), await readFile(path.join(PATHS.lexique, name), 'utf8'), name);
  }
});

test('les corrections de noms s appliquent et restent symetriques', async () => {
  const [meta, catalog] = await load();
  const before = new Map(catalog.organs.find(o => o.id === 'cerveau').parts.map(p => [p.id, p.fr]));
  await correct(meta, catalog);
  const brain = catalog.organs.find(o => o.id === 'cerveau').parts;
  assert.ok(brain.some(p => p.fr !== before.get(p.id)), 'aucun nom corrige');
  assert.equal(brain.filter(p => p.unverified).length, 6);
});

test('chaque fiche cite sa source et chaque visite a des etapes', async () => {
  for (const [key, text] of Object.entries(await cards())) assert.match(text, /^Source/m, key);
  const [meta] = await load();
  const all = await tours(new Set([...meta.parts.map(p => p.en), ...meta.groups.map(g => g.en)]));
  assert.ok(all.length >= 3);
  for (const tour of all) assert.ok(tour.steps.length >= 2 && tour.source, tour.title);
});
