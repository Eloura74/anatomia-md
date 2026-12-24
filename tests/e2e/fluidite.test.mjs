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

test('aucune erreur dans la console', () => assert.deepEqual(s.errors, []));
