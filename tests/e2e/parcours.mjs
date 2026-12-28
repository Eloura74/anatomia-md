// Parcours complets dans un vrai navigateur, contre le serveur de developpement.
// usage : npm run test:e2e   (le site doit etre construit : npm run build)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from '../../scripts/dev-server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

export async function session({ width = 1100, height = 720, touch = false, init } = {}) {
  const server = createServer({});
  await new Promise(done => server.listen(0, done));
  const browser = await chromium.launch({ args: ARGS });
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch });
  if (init) await context.addInitScript(init);
  // Qualite economique : le rendu logiciel des essais est lent.
  await context.addInitScript(() => { try { if (!localStorage.getItem('anatomia.prefs')) localStorage.setItem('anatomia.prefs', '{"quality":"eco"}'); } catch {} });
  const page = await context.newPage();
  const errors = [];
  page.on('console', m => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  page.on('pageerror', e => errors.push('PAGE ' + String(e).slice(0, 300)));
  page.setDefaultTimeout(180_000);
  const base = `http://localhost:${server.address().port}/`;
  const load = async (hash = '') => {
    await page.goto(base + hash);
    await page.waitForFunction(() => window.atlas && window.atlas.studio);
    await page.evaluate(() => document.querySelector('#intro[open]')?.close());
    // DISSOUT=1 : essayer avec la dissolution, que seule une vraie carte graphique active d'habitude.
    if (process.env.DISSOUT) await page.evaluate(() => { Object.getPrototypeOf(window.atlas.viewer).dissolves = true; });
  };
  const close = async () => { await browser.close(); server.close(); };
  return { page, errors, load, close, base };
}
