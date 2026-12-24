// Classe en direct : un professeur et un eleve, deux navigateurs, un vrai serveur.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createClassServer } from '../../scripts/classe-server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let browser, server, teacher, pupil;
const errors = [];

async function open(hash, viewport) {
  const context = await browser.newContext({ viewport });
  await context.addInitScript(() => { try { localStorage.setItem('anatomia.prefs', '{"quality":"eco"}'); } catch {} });
  const page = await context.newPage();
  page.on('console', m => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  page.on('pageerror', e => errors.push('PAGE ' + String(e).slice(0, 300)));
  page.setDefaultTimeout(240_000);
  await page.goto(`http://localhost:${server.server.address().port}/${hash}`);
  await page.waitForFunction(() => window.atlas && window.atlas.studio);
  return page;
}

before(async () => {
  server = createClassServer({ token: 'cle-d-essai' });
  await new Promise(done => server.server.listen(0, done));
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  teacher = await open('#prof=cle-d-essai', { width: 1200, height: 760 });
  pupil = await open(`#classe=${server.room.code}`, { width: 390, height: 800 });
});
after(async () => { await browser?.close(); server.server.closeAllConnections(); server.server.close(); });

const chosen = page => page.evaluate(() => [...window.atlas.state.selection].length);

test('le professeur voit son QR code et le nombre d eleves', async () => {
  await teacher.waitForSelector('#classe-qr', { state: 'visible' });
  await teacher.waitForFunction(() => document.getElementById('classe-count').textContent.startsWith('1 élève'));
  assert.equal(await pupil.locator('#classe-student').isVisible(), true);
  assert.equal(await pupil.locator('#intro').evaluate(d => d.open), false);
});

test('l ecran de l eleve suit celui du professeur', async () => {
  await teacher.evaluate(() => window.atlas.choose(window.atlas.concepts.find(c => c.en === 'soleus')));
  await pupil.waitForFunction(() => window.atlas.state.concept?.en === 'soleus');
  assert.equal(await chosen(pupil), await chosen(teacher));
  // Une piece masquee par le professeur l'est aussi chez l'eleve.
  await teacher.evaluate(() => { window.atlas.state.hidden.add(3); window.atlas.refresh(); });
  await pupil.waitForFunction(() => window.atlas.state.hidden.has(3));
});

test('question sur la structure designee : les noms sont caches, la reponse comptee, la correction affichee', async () => {
  await teacher.click('#classe-identify');
  await pupil.waitForSelector('#classe-answers .answer');
  assert.equal(await pupil.locator('#classe-answers .answer').count(), 4);
  assert.equal(await pupil.locator('#info').isVisible(), false);
  const good = await teacher.locator('#classe-results .answer.correct span').textContent();
  await pupil.locator('#classe-answers .answer', { hasText: good }).first().click();
  await teacher.waitForFunction(() => document.getElementById('classe-asked').textContent.includes('(1 réponse)'));
  await teacher.click('#classe-reveal');
  await pupil.waitForFunction(() => document.getElementById('classe-note').textContent === 'Bonne réponse.');
  assert.equal(await pupil.locator('#info').count(), 1);
  await teacher.click('#classe-clear');
  await pupil.waitForSelector('#classe-quiz', { state: 'hidden' });
});

test('l eleve explore librement puis revient', async () => {
  await pupil.click('#view', { position: { x: 30, y: 250 } });
  await pupil.waitForSelector('#classe-resume', { state: 'visible' });
  await teacher.evaluate(() => window.atlas.choose(window.atlas.concepts.find(c => c.en === 'pectoralis major')));
  await teacher.waitForTimeout(2500);
  assert.notEqual(await pupil.evaluate(() => window.atlas.state.concept?.en), 'pectoralis major');
  await pupil.click('#classe-resume');
  await pupil.waitForFunction(() => window.atlas.state.concept?.en === 'pectoralis major');
});

test('organe et physiologie suivent aussi', async () => {
  await teacher.evaluate(() => window.atlas.startPhysiology('coeur', 2));
  await pupil.waitForSelector('#physio', { state: 'visible' });
  assert.equal(await pupil.evaluate(() => window.atlas.studio.organ.id), 'coeur');
  await teacher.click('#physio-quit');
  await pupil.waitForSelector('#physio', { state: 'hidden' });
});

test('fin de seance, sans erreur dans la console', async () => {
  await teacher.click('#classe-end');
  await pupil.waitForFunction(() => document.getElementById('classe-title').textContent === 'La séance est terminée');
  assert.deepEqual(errors, []);
});
