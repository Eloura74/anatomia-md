// Essai de l'application installee : elle demarre, charge les deux corps, les organes et la classe en direct.
// usage : node smoke.mjs <chemin de l'executable | electron> [dossier des captures]
// Demande le paquet playwright (npm install --no-save playwright).
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { _electron } = require('playwright');
const [executablePath, shots = 'captures'] = process.argv.slice(2);
const unpackaged = /electron(\.exe)?$/.test(executablePath);
await mkdir(shots, { recursive: true });
const profile = await mkdtemp(path.join(os.tmpdir(), 'anatomia-essai-'));
const app = await _electron.launch({
  executablePath, timeout: 180_000,
  args: [...(unpackaged ? [path.dirname(fileURLToPath(import.meta.url)), '--no-sandbox'] : []), `--user-data-dir=${profile}`],
});
// Visible dans le resume d'une execution GitHub comme sur la console.
const note = (title, text) => console.log(`::notice title=${title}::${String(text).replaceAll('\n', ' ')}`);
const page = await app.firstWindow();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
const ready = () => page.waitForFunction(() => window.atlas?.studio && !window.atlas.viewer.loading, null, { timeout: 420_000 });
const shot = name => page.screenshot({ path: path.join(shots, `${name}.png`) });
const menu = label => app.evaluate(({ Menu }, label) => {
  const find = items => { for (const i of items) { if (i.label === label) return i; const s = i.submenu && find(i.submenu.items); if (s) return s; } };
  find(Menu.getApplicationMenu().items).click();
}, label);

await ready();
const male = await page.evaluate(() => {
  const gl = document.querySelector('#view').getContext('webgl2');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  return { parts: window.atlas.meta.parts.length, renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'inconnu' };
});
assert.ok(male.parts > 900, `corps masculin : ${male.parts} pieces`);
note('Corps masculin', `${male.parts} pieces`);
note('Moteur graphique', male.renderer);
await page.evaluate(() => { document.querySelector('#intro[open]')?.close(); localStorage.setItem('anatomia.corps.vu', '1'); });
await page.waitForTimeout(3000);
await shot('1-homme');

await Promise.all([page.waitForEvent('load', { timeout: 180_000 }), page.click('[data-sex="f"]')]);
await ready();
const female = await page.evaluate(() => ({ sex: window.atlas.meta.sex, parts: window.atlas.meta.parts.length }));
assert.equal(female.sex, 'f');
note('Corps feminin', `${female.parts} pieces`);
await page.waitForTimeout(3000);
await shot('2-femme');

// Chaque organe doit etre dans l'application : jusqu'a la 4.2.0, douze sur quinze n'etaient pas copies.
const organs = await page.evaluate(async () => {
  const list = (await (await fetch('data/organs.json')).json()).organs, missing = [];
  for (const o of list) { const r = await fetch(o.premium ? `api/organ?id=${o.id}` : `data/organ_${o.id}.bin`); if (!r.ok || (await r.arrayBuffer()).byteLength < 50_000) missing.push(o.id); }
  return { total: list.length, missing };
});
assert.deepEqual(organs.missing, [], 'organes absents de l’application');
note('Organes', `${organs.total} sur ${organs.total}`);
await page.evaluate(() => window.atlas.setMode('studio', 'coeur'));
await page.waitForFunction(() => window.atlas.studio.organ?.id === 'coeur', null, { timeout: 180_000 });
await page.waitForTimeout(3000);
await shot('3-coeur');
await page.click('#mode-body');

await Promise.all([page.waitForURL(/#prof=/, { timeout: 180_000 }), menu('Lancer une classe en direct')]);
await ready();
await page.waitForSelector('#classe:not([hidden])', { timeout: 180_000 });
const join = await page.textContent('#classe-url');
assert.match(join, /#classe=/);
const reply = await fetch(join.split('#')[0]);
assert.equal(reply.status, 200, 'page des eleves');
note('Classe en direct', 'page des eleves servie sur le reseau local');
await shot('4-classe');
await Promise.all([page.waitForURL(u => !String(u).includes('#prof='), { timeout: 180_000 }), menu('Terminer la classe')]);
await ready();

assert.deepEqual(errors, []);
note('Essai', 'reussi');
await app.close();
