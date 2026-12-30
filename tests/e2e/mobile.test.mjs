// Couche des applications Android et iPhone, avec un faux pont Capacitor : le vrai est essaye par mobile/probe.js.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

const open = [];
after(async () => { for (const s of open) await s.close(); });
const bridge = platform => `(() => {
  const calls = window.calls = [], heard = window.heard = {}, files = window.files = {};
  window.Capacitor = {
    isNativePlatform: () => true, getPlatform: () => '${platform}',
    addListener: (plugin, name, fn) => { heard[name] = fn; },
    nativePromise: async (plugin, method, o) => {
      calls.push([method, o.directory || '', o.path || (o.files || []).join()]);
      if (method === 'writeFile') { files[o.path] = atob(o.data); return { uri: 'file:///' + o.path }; }
      if (method === 'appendFile') files[o.path] += atob(o.data);
      if (method === 'share') throw new Error('Share canceled');
      return {};
    },
  };
  localStorage.setItem('anatomia.intro', '1'); localStorage.setItem('anatomia.tutoriel', '{"vu":1}');
})()`;
async function phone(platform) {
  const s = await session({ width: 390, height: 844, touch: true, init: bridge(platform) });
  open.push(s);
  await s.load();
  await s.page.waitForFunction(() => !window.atlas.viewer.loading);
  return s;
}

test('Android : fichier garde dans Documents, partage annule sans erreur, retour qui referme', async () => {
  const s = await phone('android'), { page } = s;
  assert.equal(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then(r => r.length)), 0);
  // Un gros fichier passe en plusieurs morceaux et se recolle a l'identique.
  await page.evaluate(() => localStorage.setItem('anatomia.planche', '{"mode":"noms","look":"gravure","page":"portrait","count":8}'));
  await page.evaluate(() => window.atlas.openPlate());
  await page.waitForFunction(() => document.querySelectorAll('#plate-list li').length >= 8);
  await page.click('#plate-pdf');
  await page.waitForFunction(() => window.calls.some(c => c[0] === 'share'));
  const [path, text] = await page.evaluate(() => Object.entries(window.files)[0]);
  assert.match(path, /^Anatomia MD\/planche-.*\.pdf$/);
  assert.ok(text.startsWith('%PDF') && text.trimEnd().endsWith('%%EOF'));
  const start = Number(text.match(/startxref\n(\d+)\n%%EOF\s*$/)[1]);
  assert.equal(text.slice(start, start + 4), 'xref', 'morceaux mal recolles');
  assert.equal((await page.evaluate(() => window.calls[0]))[1], 'DOCUMENTS');

  const back = () => page.evaluate(() => window.heard.backButton());
  await back();
  assert.equal(await page.locator('#plate').isVisible(), false);
  await page.evaluate(() => window.atlas.setMode('studio', 'coeur'));
  await page.waitForFunction(() => window.atlas.studio.organ?.id === 'coeur');
  await back();
  await page.waitForFunction(() => !document.body.classList.contains('studio'));
  // Les deux appuis se suivent de pres : le rendu logiciel ne doit pas laisser passer le delai.
  assert.match(await page.evaluate(() => { window.heard.backButton(); const text = document.getElementById('toast').textContent; window.heard.backButton(); return text; }), /encore une fois/);
  assert.ok(await page.evaluate(() => window.calls.some(c => c[0] === 'minimizeApp')));
  assert.equal(await page.locator('#print-card').isVisible(), false);
  assert.deepEqual(s.errors, []);
});

test('lentille au doigt : elle suit le glissement et garde le corps immobile', async () => {
  const s = open[0], { page } = s;
  await page.evaluate(() => document.getElementById('btn-lens').click());
  // le canevas mesure 300 × 150 tant qu'aucune image n'est dessinée : attendre une place stable
  await page.waitForFunction(() => {
    const b = document.getElementById('lens').getBoundingClientRect(), key = [b.x, b.y, b.width, b.height].map(Math.round).join();
    const same = window.lensKey === key; window.lensKey = key;
    return same && b.width > 100 && Math.abs(b.width - b.height) < 4;
  }, null, { polling: 300 });
  const before = await page.evaluate(() => { const b = document.getElementById('lens').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, eye: window.atlas.viewer.camera.position.toArray() }; });
  const touch = await page.context().newCDPSession(page), send = (type, x, y) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await send('touchStart', before.x, before.y);
  for (let i = 1; i <= 5; i++) await send('touchMove', before.x + i * 8, before.y + i * 12);
  await send('touchEnd');
  await page.waitForTimeout(1200);
  const now = await page.evaluate(() => { const b = document.getElementById('lens').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, eye: window.atlas.viewer.camera.position.toArray() }; });
  assert.ok(Math.abs(now.x - before.x - 40) < 6 && Math.abs(now.y - before.y - 60) < 6, JSON.stringify({ before, now }));
  assert.deepEqual(now.eye, before.eye);
});

test('iPhone : sons en CAF, partage depuis le cache, pages annexes dans une boite', async () => {
  const s = await phone('ios'), { page } = s, asked = [];
  page.on('request', r => /voice\/.*\.(caf|opus)/.test(r.url()) && asked.push(r.url()));
  await page.evaluate(() => { const { select, conceptOfPart, meta } = window.atlas; const i = meta.parts.findIndex(p => p.en === 'right femur'); (select || (() => {}))([i], conceptOfPart?.(i)); });
  await page.waitForFunction(() => !document.getElementById('say-name').hidden);
  await page.evaluate(() => { const { choose, concepts, meta } = window.atlas, list = [...(concepts.values?.() || concepts)]; choose(list.find(c => c.en === 'right femur') || meta.parts[0]); });
  await page.evaluate(() => document.getElementById('say-name').click());
  await page.waitForTimeout(1500);
  assert.ok(asked.length && asked.every(u => u.includes('.caf')), asked.join());
  await page.evaluate(() => { const a = document.createElement('a'); a.href = 'mentions.html'; a.target = '_blank'; document.body.append(a); a.click(); });
  assert.equal(await page.locator('#reader').isVisible(), true);
  assert.equal(page.context().pages().length, 1);
});
