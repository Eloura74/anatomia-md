// Test de fluidite dans l'application : une vraie mesure, puis le reglage.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let s;
before(async () => { s = await session(); await s.load(); });
after(async () => { await s?.close(); });

test('le test mesure, regle la qualite et rend la vue', async () => {
  const position = () => s.page.evaluate(() => window.atlas.viewer.camera.position.toArray().map(v => v.toFixed(2)));
  const before = await position();
  await s.page.click('#btn-look');
  await s.page.click('#perf-run');
  await s.page.waitForSelector('#perf-result p.main', { timeout: 200000 });
  const text = await s.page.textContent('#perf-result');
  assert.match(text, /[\d,]+ images par seconde en qualité haute/);
  const chosen = await s.page.evaluate(() => window.atlas.prefs.get().quality);
  assert.match(text, new RegExp(`Qualité réglée sur « ${chosen === 'eco' ? 'Économe' : 'Automatique'} »`));
  assert.equal(await s.page.locator('#perf-pill').isHidden(), true);
  assert.deepEqual(await position(), before);
});

// Les essais tournent eux-memes sans carte graphique : l'avertissement doit donc etre la.
test('sans carte graphique, l application le dit et explique quoi faire', async () => {
  await s.page.keyboard.press('Escape');
  await s.page.click('#gpu-pill');
  assert.match(await s.page.textContent('#gpu-help'), /accélération graphique/);
  await s.page.click('#gpu-help form button');
  assert.equal(await s.page.locator('#gpu-help').evaluate(d => d.open), false);
  await s.page.evaluate(() => window.atlas.prefs.set('quality', 'auto'));
  assert.deepEqual(await s.page.evaluate(() => [window.atlas.viewer.software, window.atlas.viewer.quality]), [true, false]);
});

test('aucune erreur dans la console', () => assert.deepEqual(s.errors, []));
