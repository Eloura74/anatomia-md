// Tutoriel interactif : propose au premier demarrage, chaque etape realisable, tout est referme en sortant, relancable.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let s;
before(async () => { s = await session(); });
after(async () => { await s?.close(); });
const run = (fn, arg) => s.page.evaluate(fn, arg);
const ready = () => s.page.waitForFunction(() => window.atlas && window.atlas.studio && !window.atlas.viewer.loading);
const title = () => s.page.textContent('#tuto-title');

test('premier demarrage : l accueil propose le tutoriel, qui commence', async () => {
  await s.page.goto(s.base);
  await ready();
  await s.page.click('#intro [data-tutorial]');
  await s.page.waitForSelector('#tuto:not([hidden])');
  assert.match(await title(), /Tournez/);
});

test('chaque etape : « Montrez-moi » realise le geste attendu, sans erreur', async () => {
  const total = await run(() => window.atlas.meta.tutorial.reduce((n, c) => n + c.steps.length, 0)), seen = [];
  for (let n = 0; n < total; n++) {
    const name = await title();
    seen.push(name);
    await s.page.waitForTimeout(250);
    if (await s.page.isVisible('#tuto-show')) {
      await s.page.click('#tuto-show');
      await s.page.waitForFunction(() => /C’est fait/.test(document.querySelector('#tuto-state').textContent), null, { timeout: 60_000 })
        .catch(() => assert.fail(`etape sans effet : ${name}`));
    }
    // La bulle reste entierement a l'ecran, et utilisable meme par-dessus une boite de dialogue.
    const box = await s.page.locator('#tuto').boundingBox();
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 1101 && box.y + box.height <= 721, `${name} : ${JSON.stringify(box)}`);
    if (n < total - 1) { await s.page.click('#tuto-next'); await s.page.waitForFunction(old => document.querySelector('#tuto-title').textContent !== old, name); }
  }
  assert.equal(new Set(seen).size, total);
});

test('fin : tout est referme, et les chapitres sont retenus', async () => {
  await s.page.click('#tuto-next');
  await s.page.waitForSelector('#tuto', { state: 'hidden' });
  assert.equal(await s.page.locator('dialog[open]').count(), 0);
  const state = await run(() => ({ mode: document.body.className, picked: window.atlas.state.selection.size, clip: window.atlas.state.clip.axis, render: window.atlas.viewer.style, saved: JSON.parse(localStorage.getItem('anatomia.tutoriel')) }));
  assert.doesNotMatch(state.mode, /studio|physiology|quizzing|tutoring/);
  assert.deepEqual([state.picked, state.clip, state.render], [0, 0, 'classic']);
  assert.equal(state.saved.chapitres.length, 9);
});

test('il ne revient pas seul, et se relance depuis l aide', async () => {
  await s.page.reload();
  await ready();
  assert.equal(await s.page.locator('dialog[open]').count(), 0);
  await s.page.click('#btn-help');
  await s.page.click('#help [data-tutorial]');
  await s.page.waitForSelector('#tuto:not([hidden])');
  await s.page.selectOption('#tuto-chapter', '6');
  await s.page.waitForFunction(() => /hologramme/.test(document.querySelector('#tuto-title').textContent));
  await s.page.click('#tuto-quit');
  assert.equal(await s.page.isHidden('#tuto'), true);
});

test('aucune erreur dans la console', () => assert.deepEqual(s.errors, []));
