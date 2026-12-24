// Fiche d'une structure : texte source, reperes mesures, voisins, et atelier d'organes.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let t;
before(async () => { t = await session(); await t.load(); await t.page.waitForFunction(() => !window.atlas.viewer.loading); });
after(() => t.close());

const choose = name => t.page.evaluate(name => window.atlas.choose(window.atlas.concepts.find(c => c.en === name)), name);

test('un os : fiche avec sa source, dimensions et voisins', async () => {
  await choose('thyroid cartilage');
  assert.match(await t.page.textContent('#card'), /pomme d'Adam.*OpenStax.*non relue/s);
  assert.match(await t.page.textContent('#measures'), /Dimensions.*hauteur \d.*Niveau vertébral.*C\d/s);
  assert.ok(await t.page.locator('#near button').count() > 2);
});

test('montrer avec ses voisins isole la structure et ce qui la touche', async () => {
  await t.page.click('#act-near');
  const seen = await t.page.evaluate(() => ({ shown: window.atlas.state.isolated.size, chosen: window.atlas.state.concept.en }));
  assert.equal(seen.chosen, 'thyroid cartilage');
  assert.ok(seen.shown > 3 && seen.shown < 40, String(seen.shown));
  await t.page.click('#btn-reset');
});

test('toucher un voisin ouvre sa fiche', async () => {
  await choose('left patella');
  const first = t.page.locator('#near button').first(), name = await first.textContent();
  await first.click();
  assert.equal(await t.page.textContent('#name'), name);
  await t.page.click('#btn-reset');
});

test('un ensemble a sa fiche et dit ce que le modele y range', async () => {
  await choose('hand');
  assert.match(await t.page.textContent('#card'), /La main.*OpenStax/s);
  assert.match(await t.page.textContent('#measures'), /Dans ce modèle.*\d+ pièces : /s);
  await choose('knee');
  assert.match(await t.page.textContent('#measures'), /Dans ce modèle.*[Pp]atella/s);
  await t.page.click('#btn-reset');
});

test('dans l atelier, la structure choisie a sa fiche', async () => {
  await choose('liver');
  await t.page.click('#act-studio');
  await t.page.waitForFunction(() => window.atlas.studio.organ?.id === 'foie');
  await t.page.locator('#part-list li button').first().click();
  assert.match(await t.page.textContent('#picked-card'), /non relue/);
  assert.deepEqual(t.errors, []);
});
