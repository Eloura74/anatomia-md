// Mode relecture dans l'application : avis, conservation, export.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { session } from './parcours.mjs';

let s;
before(async () => { s = await session(); await s.load(); });
after(async () => { await s?.close(); });
const run = (fn, arg) => s.page.evaluate(fn, arg);
const choose = en => run(name => window.atlas.choose(window.atlas.concepts.find(c => c.en === name)), en);

test('hors du mode relecture, rien ne s affiche', async () => {
  await choose('pectoralis major');
  assert.equal(await s.page.locator('fieldset.review').count(), 0);
  assert.equal(await s.page.locator('#review-pill').isHidden(), true);
});

test('avis sur un nom et une fiche, conserves apres rechargement', async () => {
  await s.page.click('#btn-help');
  await s.page.click('#review-start');
  await s.page.fill('#review-name', 'Relecteur d essai');
  await s.page.click('#review-close');
  await choose('pectoralis major');
  assert.equal(await s.page.locator('#review-sheet fieldset.review').count(), 2);
  await s.page.click('fieldset[data-key="muscle:pectoralis major"] button[data-verdict="fix"]');
  await s.page.fill('fieldset[data-key="muscle:pectoralis major"] textarea', 'à préciser');
  await s.load();
  await choose('pectoralis major');
  assert.equal(await s.page.inputValue('fieldset[data-key="muscle:pectoralis major"] textarea'), 'à préciser');
  assert.match(await s.page.textContent('#review-pill'), /1 avis/);
});

test('organe et phase de physiologie ont aussi leur avis', async () => {
  await run(() => window.atlas.setMode('studio', 'foie'));
  await s.page.locator('#part-list button.part').first().click();
  assert.match(await s.page.getAttribute('#review-part fieldset', 'data-key'), /^organe:foie\//);
  assert.equal(await s.page.getAttribute('#review-organ fieldset', 'data-key'), 'fiche:liver');
  await run(() => window.atlas.startPhysiology('respiration'));
  assert.equal(await s.page.getAttribute('#review-phase fieldset', 'data-key'), 'physio:respiration/inspiration');
  await s.page.click('#physio-quit');
  assert.equal(await s.page.locator('#review-phase fieldset').count(), 0);
});

test('bilan, element suivant et export tableur', async () => {
  await s.page.click('#review-pill');
  assert.equal(await s.page.locator('#review-stats tr').count(), 6);
  assert.match(await s.page.locator('#review-stats').innerText(), /Fiches d’anatomie/);
  const [download] = await Promise.all([s.page.waitForEvent('download'), s.page.click('#review-csv')]);
  const csv = await readFile(await download.path(), 'utf8');
  assert.match(csv, /muscle:pectoralis major;.*;À corriger;à préciser;Relecteur d essai/);
  await s.page.selectOption('#review-kind', 'physio');
  await s.page.click('#review-next');
  await s.page.waitForSelector('#review-phase fieldset[data-key^="physio:voyage/"]');
  await s.page.click('#physio-quit');
});

test('aucune erreur dans la console', () => assert.deepEqual(s.errors, []));
