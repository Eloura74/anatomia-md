// Contenu : copies a jour, corrections appliquees, visites et fiches exploitables.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PATHS } from '../../scripts/lib/paths.mjs';
import { anatomy, baseName, cards, correct, muscles, tours } from '../../scripts/lib/content.mjs';

const json = async file => JSON.parse(await readFile(file, 'utf8'));
const load = async () => [await json(path.join(PATHS.body, 'atlas.json')), await json(path.join(PATHS.organs, 'organs.json'))];
const loadFemale = () => json(path.join(PATHS.female, 'atlas.json'));

test('la copie Unreal du lexique est a jour (sinon : npm run sync:unreal)', async () => {
  for (const name of ['fiches_fr.txt', 'noms_fr.tsv', 'organes_fr.tsv', 'visites_fr.txt']) {
    assert.equal(await readFile(path.join(PATHS.unrealLexique, name), 'utf8'), await readFile(path.join(PATHS.lexique, name), 'utf8'), name);
  }
});

test('les corrections de noms s appliquent et restent symetriques', async () => {
  const [meta, catalog] = await load();
  const before = new Map(catalog.organs.find(o => o.id === 'cerveau').parts.map(p => [p.id, p.fr]));
  await correct(meta, catalog, await loadFemale());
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

test('fiches des muscles : chaque nom existe dans le modele et chaque entree est sourcee', async () => {
  const { list, index } = await muscles();
  const atlas = JSON.parse(await readFile(new URL('../../assets/anatomy/body/atlas.json', import.meta.url), 'utf8'));
  const base = name => name.replace(/\b(left|right)\s+/i, '');
  const names = new Set([...atlas.parts, ...atlas.groups].map(p => base(p.en)));
  for (const name of Object.keys(index)) assert.ok(names.has(name), `muscle absent du modele : ${name}`);
  for (const muscle of list) {
    assert.ok(muscle.title && muscle.url?.startsWith('https://theodora.com/anatomy/'), `sans titre ou sans source : ${muscle.name}`);
    assert.ok(muscle.origin || muscle.nerve || muscle.note, `entree vide : ${muscle.name}`);
    for (const [title, url] of muscle.checks || []) assert.ok(title && url.startsWith('https://'), `source de correction : ${muscle.name}`);
  }
  // Erreurs de 1918 corrigees : elles ne doivent pas revenir.
  const card = name => list[index[name]];
  assert.match(card('fibularis brevis').action, /éversion/);
  assert.match(card('diaphragm').nerve, /C3 à C5/);
  assert.match(card('abductor pollicis brevis').nerve, /C8, T1/);
  assert.ok(card('fibularis brevis').checks.length);
});

test('corps feminin : chaque piece a un nom francais, gauche et droite sont du bon cote', async () => {
  const [meta, catalog] = await load();
  const female = await loadFemale();
  await correct(meta, catalog, female);
  for (const p of female.parts) assert.ok(p.fr, `sans nom francais : ${p.en}`);
  assert.equal(new Set(female.parts.map(p => p.id)).size, female.parts.length, 'identifiants en double');
  // Vu de face, la gauche du sujet est du cote des x positifs.
  const side = name => { const p = female.parts.find(q => q.en === name); assert.ok(p, `absent : ${name}`); return p.mesh.center?.[0] ?? (p.mesh.min[0] + p.mesh.max[0]) / 2; };
  for (const thing of ['nipple', 'ovary', 'round ligament of uterus']) {
    assert.ok(side(`left ${thing}`) > side(`right ${thing}`), `${thing} : gauche et droite inversees`);
  }
});

test('chaque piece des deux corps et des organes a un texte, et chaque fiche d anatomie cite sa source', async () => {
  const [meta, catalog] = await load(), female = await loadFemale();
  await correct(meta, catalog, female);
  const organParts = catalog.organs.flatMap(o => o.parts);
  const named = [...meta.parts, ...meta.groups, ...female.parts, ...female.groups, ...organParts];
  const { list, index, unused } = await anatomy(named.map(s => s.en));
  assert.deepEqual(unused, [], 'noms de fiche sans structure');
  for (const card of list) assert.ok(card.what?.length && (card.book || card.uberon), JSON.stringify(card));
  const short = await cards(), { index: muscle } = await muscles();
  const covered = name => index[name] !== undefined || muscle[name] !== undefined
    || short[name] || short[`* ${name}`] || short[`female ${name}`];
  for (const parts of [meta.parts, female.parts, organParts]) {
    assert.deepEqual([...new Set(parts.map(p => baseName(p.en)))].filter(name => !covered(name)), []);
  }
});
