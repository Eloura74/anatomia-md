// Mouvements articulaires, corps vivant et narration enregistree.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let s;
const asked = [];
before(async () => {
  s = await session();
  s.page.on('request', r => r.url().includes('/voice/') && asked.push(new URL(r.url()).pathname));
  await s.load();
  await s.page.waitForFunction(() => !window.atlas.viewer.loading);
});
after(async () => { await s?.close(); });
const run = (fn, arg) => s.page.evaluate(fn, arg);
const open = async id => { await run(x => window.atlas.startPhysiology(x), id); await s.page.waitForSelector('#physio:not([hidden])'); };
const quit = () => s.page.click('#physio-quit');
const scrub = value => run(v => { const range = document.querySelector('#physio-scrub'); range.value = v; range.dispatchEvent(new Event('input')); }, value);

// Centre d'une piece d'apres ses sommets actuels, et empreinte de toute la geometrie.
const centre = name => run(en => {
  const i = window.atlas.meta.parts.findIndex((p, k) => p.en === en && window.atlas.viewer.parts[k]);
  const a = window.atlas.viewer.parts[i].mesh.geometry.attributes.position.array, sum = [0, 0, 0];
  for (let v = 0; v < a.length; v++) sum[v % 3] += a[v];
  return sum.map(x => x / (a.length / 3));
}, name);
const fingerprint = () => run(() => window.atlas.viewer.parts.reduce((total, item) => {
  if (item) for (const x of item.mesh.geometry.attributes.position.array) total += x;
  return total;
}, 0));

for (const [id, bone, check] of [
  ['coude', 'right radius', (from, to) => to[2] > from[2] + 0.05 && to[1] > from[1] + 0.05],
  ['genou', 'right tibia', (from, to) => to[2] < from[2] - 0.05],
  ['cheville', '', (from, to) => to[1] < from[1] - 0.02],
  ['epaule', 'right radius', (from, to) => to[0] < from[0] - 0.1 && to[1] > from[1] + 0.1],
  ['hanche', 'right tibia', (from, to) => to[2] > from[2] + 0.2],
  ['poignet', 'right third metacarpal bone', (from, to) => to[2] > from[2] + 0.02],
  // Pronation : le pouce, lateral, passe en dedans.
  ['avantbras', 'distal phalanx of right thumb', (from, to) => to[0] > from[0] + 0.05],
]) {
  test(`${id} : l os mobile bouge dans le bon sens, le cote gauche ne bouge pas, puis tout revient`, async () => {
    const name = id === 'cheville' ? await run(() => window.atlas.meta.parts.find(p => /metatarsal/.test(p.en) && p.mesh.max[0] < 0).en) : bone;
    const start = await fingerprint(), from = await centre(name);
    const left = ['genou', 'cheville', 'hanche'].includes(id) ? 'left tibia' : 'left radius', still = await centre(left);
    await open(id);
    await scrub(1000);
    assert.ok(check(from, await centre(name)), `${name} : ${from} puis ${await centre(name)}`);
    assert.deepEqual(await centre(left), still);
    assert.ok(await s.page.locator('#physio-muscles li').count() >= 4);
    // Le seul membre, un seul muscle, puis tout revient par « Reinitialiser ».
    const shown = () => run(() => window.atlas.viewer.parts.filter(p => p && p.mesh.visible).length);
    const every = await shown();
    await s.page.click('#physio-focus');
    assert.ok(await shown() < every);
    await run(() => document.querySelector('#physio-muscles li button').click());
    assert.equal(await run(() => document.querySelectorAll('#physio-muscles [aria-pressed=true]').length), 1);
    await s.page.click('#physio-reset');
    assert.equal(await shown(), every);
    await quit();
    assert.equal(await fingerprint(), start);
  });
}

test('un muscle qui agit propose de le voir en mouvement, pas les autres', async () => {
  await s.page.fill('#q', 'brachial');
  await run(() => window.atlas.choose(window.atlas.concepts.find(c => c.en === 'left brachialis')));
  assert.equal(await s.page.locator('#act-motion').isHidden(), false);
  await s.page.click('#act-motion');
  await s.page.waitForSelector('#physio:not([hidden])');
  assert.match(await s.page.textContent('#physio-title'), /coude/);
  await quit();
  await run(() => window.atlas.choose(window.atlas.concepts.find(c => c.en === 'left femur')));
  assert.equal(await s.page.locator('#act-motion').isHidden(), true);
});

test('corps vivant : les poumons respirent, puis tout revient', async () => {
  await open('vivant');
  const lung = () => run(() => window.atlas.viewer.parts.find((item, i) => item && /lobe of right lung/.test(window.atlas.meta.parts[i].en)).mesh.scale.x);
  const seen = new Set();
  for (let n = 0; n < 6; n++) { seen.add((await lung()).toFixed(3)); await s.page.waitForTimeout(700); }
  assert.ok(seen.size > 2, [...seen].join(' '));
  await quit();
  assert.equal(await lung(), 1);
});

test('narration : le texte enregistre est charge et surligne, et la voix se coupe', async () => {
  const keys = await run(() => fetch('voice/index.json').then(r => r.json()).then(d => d.keys.length));
  assert.ok(keys >= 100, `${keys} enregistrements`);
  asked.length = 0;
  await open('coude');
  await s.page.waitForFunction(() => document.querySelector('#physio-text').classList.contains('reading'));
  assert.ok(asked.some(path => path.endsWith('.opus')), asked.join());
  await s.page.click('#physio-sound');
  assert.equal(await s.page.textContent('#physio-sound'), 'Voix coupée');
  assert.equal(await s.page.locator('.reading').count(), 0);
  await s.page.click('#physio-sound');
  await quit();
  assert.equal(await s.page.locator('.reading').count(), 0);
});

test('aucune erreur dans la console', () => assert.deepEqual(s.errors, []));
