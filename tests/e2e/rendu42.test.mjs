// Gravure, eclairages, flou, surface de coupe, lentille et planche legendee.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { session } from './parcours.mjs';

let s;
before(async () => { s = await session({ width: 1300, height: 820 }); await s.load(); await s.page.waitForFunction(() => window.atlas?.studio && !window.atlas.viewer.loading); await s.page.waitForTimeout(1500); });
after(async () => { await s?.close(); });
const run = (fn, arg) => s.page.evaluate(fn, arg);
const settle = async () => { await run(() => window.atlas.reset()); await s.page.waitForFunction(() => !window.atlas.viewer.flight, null, { polling: 200 }); await s.page.waitForTimeout(500); };
const pref = (k, v) => run(([k, v]) => window.atlas.prefs.set(k, v), [k, v]);
// Couleur moyenne et part des pixels presque noirs, la ou il y a un sujet.
const look = () => run(() => {
  const { viewer } = window.atlas; viewer.render(true);
  const c = document.createElement('canvas'); c.width = 400; c.height = 300; const g = c.getContext('2d'); g.drawImage(viewer.canvas, 0, 0, 400, 300);
  const d = g.getImageData(0, 0, 400, 300).data; let n = 0, sum = 0, dark = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { n++; const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; sum += l; if (l < 45) dark++; }
  return { n, light: sum / n, dark: dark / n };
});

test('gravure : papier clair, traits, puis retour exact au rendu classique', async () => {
  const before = await look();
  await pref('render', 'gravure');
  const drawn = await look();
  assert.ok(drawn.light > before.light + 15, JSON.stringify({ before, drawn }));
  assert.equal(await run(() => document.documentElement.dataset.theme), 'clair');
  await pref('render', 'classic');
  const back = await look();
  assert.ok(Math.abs(back.light - before.light) < 1.5, JSON.stringify({ before, back }));
});

test('eclairages : quatre images differentes, le premier se retrouve', async () => {
  const seen = {};
  for (const name of ['studio', 'rasante', 'contre', 'douce']) { await pref('light', name); seen[name] = (await look()).light; }
  await pref('light', 'studio');
  assert.ok(Math.abs((await look()).light - seen.studio) < 1);
  assert.ok(seen.douce > seen.contre + 5, JSON.stringify(seen));
});

test('flou : le plan vise reste net, le lointain se trouble', async () => {
  const sharp = lens => run(lens => {
    const { viewer, state, meta, refresh } = window.atlas;
      state.layers = [2, 2, 0, 2, 2, 2, 2, 2]; refresh();
    const at = viewer.parts[meta.parts.findIndex(p => p.en === 'right humerus')].center;
    viewer.flight = null; viewer.controls.target.copy(at); viewer.camera.position.copy(at).add(at.clone().set(-0.42, 0, 0.1)); viewer.controls.update();
    viewer.quality = true; viewer.auto = false; viewer.photo = true; viewer.weak = false; viewer.setLens(lens); viewer.render(true);
    const c = document.createElement('canvas'); c.width = viewer.canvas.width; c.height = viewer.canvas.height; const g = c.getContext('2d'); g.fillStyle = '#446'; g.fillRect(0, 0, c.width, c.height); g.drawImage(viewer.canvas, 0, 0);
    const detail = (x0, x1, y0 = 0, y1 = 1) => { const w = Math.round((x1 - x0) * c.width), d = g.getImageData(Math.round(x0 * c.width), Math.round(y0 * c.height), w, Math.round((y1 - y0) * c.height)).data; let n = 0, top = 0; for (let i = 0; i < d.length - 8; i += 4) { const jump = Math.abs(d[i] - d[i + 4]); n += jump > 24 ? 1 : 0; top = Math.max(top, jump); } return [n, top]; };
    const out = { focus: viewer.still.focus, eye: viewer.camera.position.distanceTo(viewer.controls.target), far: detail(0.62, 0.95) }; viewer.photo = false; viewer.setLens('net'); viewer.quality = false; return out;
  }, lens);
  const net = await sharp('net'), fort = await sharp('fort');
  assert.ok(Math.abs(fort.eye - net.eye) < 1e-6, 'la caméra revient à sa place');
  assert.ok(fort.far[0] < net.far[0] * 0.4, JSON.stringify({ net, fort }));
  assert.ok(Math.abs(fort.focus - 0.42) < 0.04, `mise au point sur l’humérus : ${fort.focus}`);
  await settle();
});

test('etiquettes : chaque nom vise un point visible de sa piece', async () => {
  const wrong = await run(() => {
    const { viewer } = window.atlas, box = viewer.canvas.getBoundingClientRect();
    return viewer.census().slice(0, 25).filter(f => { const p = viewer.project(f.point); return viewer.pick(p.x + box.left, p.y + box.top)?.index !== f.index; }).length;
  });
  assert.ok(wrong <= 1, `${wrong} etiquettes sur 25 visent une autre piece`);
});

test('lentille : montre l’os sous le muscle, choisit au clic, puis rend tout comme avant', async () => {
  const states = () => run(() => window.atlas.viewer.parts.map(p => (p.mesh.visible ? 1 : 0) + (p.ghost ? 2 : 0)).join(''));
  const kept = await states();
  await s.page.click('#btn-lens');
  const at = await run(() => { const { viewer, meta } = window.atlas, p = viewer.project(viewer.parts[meta.parts.findIndex(x => x.en === 'right femur')].center); return [p.x, p.y]; });
  await s.page.mouse.move(at[0] - 5, at[1]); await s.page.mouse.move(at[0], at[1]);
  await s.page.waitForTimeout(1500);
  assert.match(await s.page.textContent('#lens-name'), /^Fémur droit/);
  const bone = await run(() => { const c = document.getElementById('lens'), d = c.getContext('2d').getImageData(c.width / 2 - 2, c.height / 2 - 2, 4, 4).data; return [d[0], d[1], d[2], d[3]]; });
  assert.ok(bone[3] > 200 && bone[1] > bone[0] * 0.75, `os attendu : ${bone}`);
  assert.equal(await states(), kept);
  await s.page.mouse.click(at[0], at[1]);
  assert.match(await s.page.textContent('#name'), /^Fémur droit/);
  await s.page.keyboard.press('Escape');
  assert.equal(await s.page.locator('#lens').isVisible(), false);
  assert.equal(await run(() => window.atlas.viewer.loupe), null);
  await settle();
});

test('planche : noms editables, muette avec corrige, PDF de deux pages', async () => {
  await run(() => localStorage.setItem('anatomia.planche', '{"mode":"muette","look":"gravure","page":"diapo","count":10}'));
  const view = await run(() => { const { camera } = window.atlas.viewer; return [...camera.position.toArray(), window.atlas.viewer.canvas.width]; });
  await run(() => window.atlas.openPlate());
  await s.page.waitForFunction(() => document.querySelectorAll('#plate-list li').length >= 10);
  assert.equal(await s.page.textContent('#plate-number'), '10');
  await s.page.fill('#plate-list li:first-child input[type=text]', 'Nom corrigé');
  await s.page.uncheck('#plate-list li:nth-child(2) input[type=checkbox]');
  assert.equal(await s.page.textContent('#plate-number'), '10');
  assert.equal(await s.page.inputValue('#plate-list li:first-child input[type=text]'), 'Nom corrigé');
  const [file] = await Promise.all([s.page.waitForEvent('download'), s.page.click('#plate-pdf')]);
  const text = readFileSync(await file.path()).toString('latin1');
  assert.match(text, /^%PDF/); assert.match(text, /\/Count 2 /);
  await s.page.click('#plate header button');
  assert.deepEqual(await run(() => { const { camera } = window.atlas.viewer; return [...camera.position.toArray(), window.atlas.viewer.canvas.width]; }), view);
  assert.equal(await run(() => window.atlas.viewer.style), 'classic');
});

test('coupe : la section est dessinee, sans erreur de console', async () => {
  await run(() => { const { state, refresh } = window.atlas; state.clip = { axis: 1, position: 0.5, tilt: 0.5, flip: false }; refresh(); });
  await s.page.waitForTimeout(800);
  assert.ok((await look()).n > 1000);
  assert.deepEqual(s.errors, []);
});
