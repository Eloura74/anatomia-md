// Corps feminin : choix, contenu partiel annonce, fiches, liens et retour au corps masculin.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let t;
before(async () => { t = await session(); await t.load(); });
after(() => t.close());

const ready = () => t.page.waitForFunction(() => window.atlas?.studio && !window.atlas.viewer.loading);
// L'evaluation peut tomber pendant le rechargement de la page : attendre la nouvelle avant de l'interroger.
const reloaded = async action => { await Promise.all([t.page.waitForEvent('load'), action()]); await ready(); };

test('le bouton Femme recharge le corps feminin et dit ce qui lui manque', async () => {
  await ready();
  const male = await t.page.evaluate(() => window.atlas.meta.parts.length);
  await reloaded(() => t.page.click('[data-sex="f"]'));
  await t.page.waitForSelector('#female-about[open]');
  assert.match(await t.page.textContent('#female-about'), /Absent/);
  await t.page.click('#female-about button');
  const state = await t.page.evaluate(() => ({
    sex: window.atlas.meta.sex, parts: window.atlas.meta.parts.length, skin: window.atlas.state.layers[0],
    names: window.atlas.concepts.map(c => c.en), tours: window.atlas.meta.tours.length,
  }));
  assert.equal(state.sex, 'f');
  assert.notEqual(state.parts, male);
  assert.equal(state.skin, 1, 'peau translucide');
  assert.equal(state.tours, 0);
  for (const name of ['uterus', 'left ovary', 'right nipple', 'skin', 'skull', 'left rib 4', 'right humerus', 'stomach', 'left vastus lateralis']) assert.ok(state.names.includes(name), name);
  assert.ok(await t.page.isVisible('#female-note'));
  assert.equal(await t.page.locator('#physio-list button').count(), 10, 'animations possibles avec les pieces de ce corps');
  assert.match(await t.page.textContent('#legal'), /Every Body.*Andreassen/);
});

test('uterus : fiche sourcee et passage a l organe detaille', async () => {
  await t.page.evaluate(() => window.atlas.choose(window.atlas.concepts.find(c => c.en === 'uterus')));
  assert.match(await t.page.textContent('#card'), /Source/);
  assert.match(await t.page.textContent('#ids'), /Human Reference Atlas/);
  await t.page.click('#act-studio');
  await t.page.waitForFunction(() => window.atlas.studio.organ?.id === 'uterus');
  await t.page.click('#mode-body');
});

test('chaque piece dit d ou elle vient', async () => {
  const sheet = async name => {
    await t.page.evaluate(name => window.atlas.choose(window.atlas.concepts.find(c => c.en === name)), name);
    return `${await t.page.textContent('#card')} ${await t.page.textContent('#ids')}`;
  };
  assert.match(await sheet('skull'), /scanner, non vérifiée.*Every Body/s);
  assert.match(await sheet('left vastus lateralis'), /Origine.*position approchée.*Andreassen/s);
  assert.match(await sheet('left humerus'), /articulé pour tenir dans la silhouette.*replacé/s);
});

test('digestion du corps feminin : elle commence a l oesophage', async () => {
  await t.page.click('#btn-reset');
  await t.page.click('#tab-mouvement');
  await t.page.locator('#physio-list button', { hasText: 'digestion' }).click();
  await t.page.waitForSelector('#physio', { state: 'visible' });
  const seen = await t.page.evaluate(() => {
    const { viewer, meta } = window.atlas;
    return meta.parts.filter((p, i) => viewer.parts[i].mesh.visible && p.layer === 6).map(p => p.en);
  });
  for (const name of ['esophagus', 'stomach', 'duodenum descending', 'ileum', 'rectum']) assert.ok(seen.includes(name), name);
  assert.equal(await t.page.locator('#physio-steps i').count(), 6);
  await t.page.keyboard.press('Escape');
  await t.page.click('#btn-reset');
});

test('le choix est memorise, et un lien vers le corps masculin y revient', async () => {
  await t.page.reload();
  await ready();
  assert.equal(await t.page.evaluate(() => window.atlas.meta.sex), 'f');
  assert.equal(await t.page.locator('#female-about[open]').count(), 0, 'pas redemande');
  await reloaded(() => t.page.evaluate(() => { location.hash = '#m=c&l=20000000&s=liver'; }));
  await t.page.waitForFunction(() => window.atlas.state.concept?.en === 'liver');
  assert.equal(await t.page.evaluate(() => window.atlas.meta.sex), undefined);
  assert.equal(await t.page.locator('[data-sex="m"].on').count(), 1);
});

test('aucune erreur dans la console', () => assert.deepEqual(t.errors, []));
