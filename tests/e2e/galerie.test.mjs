// Galerie des animations, film dans l'application, frise d'activite.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { session } from './parcours.mjs';

const open = [];
after(async () => { for (const s of open) await s.close(); });
test('galerie : une image par animation, recherche, lancement', async () => {
  const s = await session(); open.push(s);
  const { page, errors } = s, run = (fn, arg) => page.evaluate(fn, arg);
  await s.load();
  await page.waitForFunction(() => !window.atlas.viewer.loading);
  await page.click('#tab-mouvement');
  await page.click('#open-gallery');
  const ids = await page.locator('#gallery [data-animation]').evaluateAll(l => l.map(b => b.dataset.animation));
  assert.equal(ids.length, await run(() => window.atlas.meta.physiology.filter(p => p.id !== 'ovocyte').length));
  for (const id of ids) assert.ok(existsSync(new URL(`../../public/animations/${id}.webp`, import.meta.url)), `aperçu absent : ${id}`);
  await page.fill('#gallery-find', 'accroupir');
  assert.deepEqual(await page.locator('#gallery li:visible b').allTextContents(), ['S\'accroupir et se relever']);
  await page.fill('#gallery-find', 'zzz');
  assert.equal(await page.isVisible('#gallery .hint'), true);
  await page.fill('#gallery-find', '');
  await page.click('#gallery [data-animation="marche"]');
  await page.locator('#physio-frieze').waitFor();
  assert.ok(await run(() => { const c = document.getElementById('physio-frieze'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; }) > 2000);
  await page.click('#physio-quit');
  await run(() => window.atlas.startPhysiology('coude'));
  assert.equal(await page.isVisible('#physio-frieze-box'), false);
  await page.click('#physio-quit');
  assert.deepEqual(errors, []);
});
test('film : il se lit dans l’application et se ferme ; au lancement si on le choisit', async () => {
  const { page, errors } = open[0], run = (fn, arg) => page.evaluate(fn, arg);
  await run(() => { window.atlas.playFilm(); });
  await page.waitForFunction(() => document.querySelector('#film-box video')?.currentTime > 0.2);
  await page.locator('#film-box button').click();
  await page.locator('#film-box').waitFor({ state: 'detached' });
  await page.click('#btn-look');
  await page.click('[data-pref="opening"] [data-value="film"]');
  await run(() => sessionStorage.removeItem('anatomia.ouverture'));
  await page.reload();
  await page.locator('#film-box').waitFor();
  await page.locator('#film-box button').click();
  await page.reload();
  await page.waitForFunction(() => window.atlas?.studio);
  await page.waitForTimeout(500);
  assert.equal(await page.locator('#film-box').count(), 0, 'une seule fois par session');
  assert.deepEqual(errors, []);
});
test('primaire : la galerie des grands et le film ne sont pas proposés', async () => {
  const s = await session(); open.push(s);
  await s.page.addInitScript(() => localStorage.setItem('anatomia.prefs', JSON.stringify({ quality: 'eco', level: 'primaire', opening: 'film' })));
  await s.load();
  await s.page.waitForTimeout(500);
  assert.equal(await s.page.locator('#film-box').count(), 0);
  assert.equal(await s.page.isVisible('#open-gallery'), false);
});
test('chaque ligne de frise porte un nom et reste entre 0 et 100', async () => {
  const { ROWS } = await import('../../web/src/features/physiology/gait-rules.js');
  for (const [id, rows] of Object.entries(ROWS)) for (const { label, spans } of rows) { assert.ok(label, id); for (const [a, b] of spans) assert.ok(a >= 0 && b <= 100 && a < b, `${id} ${label} ${a} ${b}`); }
  assert.ok(readFileSync(new URL('../../public/presentation/film.mp4', import.meta.url)).length > 1e6);
});
