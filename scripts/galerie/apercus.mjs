// Apercus de la galerie, pris dans l'application (corps masculin). usage : node scripts/galerie/apercus.mjs [id,id…]
// Demande playwright et ffmpeg ; le site doit etre construit. Les images sont relues avant d'etre gardees.
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { session } from '../../tests/e2e/parcours.mjs';

const out = fileURLToPath(new URL('../../web/src/static/animations/', import.meta.url)), wanted = process.argv[2]?.split(',');
// Instant le plus parlant : phase, et position dans le cycle pour les mouvements (en milliemes).
const AT = { voyage: [3], coeur: [2], circulation: [1], respiration: [0], digestion: [2], urine: [1], vision: [1], pouls: [1], cerveau: [0], irrigation: [1], deglutition: [2], infarctus: [3], avc: [3], fracture: [1], calcul: [3], pneumothorax: [2], asthme: [2], embolie: [4], hernie: [3], ligament: [2], arthrose: [4], valve: [3], 'v-sang': [2], 'v-aliments': [2], 'v-urine': [1], 'v-vue': [1], 'v-geste': [2], 'v-profondeur': [2] };
const POSE = { marche: 20, course: 640, saut: 480, escalier: 80, accroupi: 420, tir: 600 };
const s = await session({ width: 960, height: 600 }), { page } = s;
await page.addInitScript(() => { for (const [k, v] of [['anatomia.intro', '1'], ['anatomia.tutoriel', '{"vu":1}'], ['anatomia.voix', '{"sound":false}'], ['anatomia.prefs', '{"quality":"haute","still":"simple","level":"universite"}']]) localStorage.setItem(k, v); });
await s.load();
await page.waitForFunction(() => !window.atlas.viewer.loading);
await page.evaluate(() => { document.body.classList.add('vitrine'); window.dispatchEvent(new Event('resize')); window.atlas.viewer.margin = 1.04; });
const ids = (await page.evaluate(() => window.atlas.meta.physiology.map(p => p.id))).filter(id => id !== 'ovocyte' && (!wanted || wanted.includes(id)));
for (const id of ids) {
  await page.evaluate(([i, at]) => window.atlas.startPhysiology(i, at || 0), [id, AT[id]?.[0]]);
  await page.waitForTimeout(POSE[id] === undefined ? 5000 : 1500);
  if (POSE[id] !== undefined) {
    await page.evaluate(v => { const play = document.getElementById('physio-play'); if (play.textContent === 'Pause') play.click(); const e = document.getElementById('physio-scrub'); e.value = v; e.dispatchEvent(new Event('input')); const { viewer: w } = window.atlas; w.flight = null; w.controls.target.set(0, 0.86, 0.1); w.camera.position.set(-3, 1.15, 1.9); w.invalidate(); }, POSE[id]);
    await page.waitForTimeout(1200);
  }
  const raw = `${out}${id}.jpg`;
  await page.screenshot({ path: raw, type: 'jpeg', quality: 95 });
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', raw, '-vf', 'scale=400:250', '-quality', '80', `${out}${id}.webp`]);
  rmSync(raw);
}
console.log(ids.length, 'aperçus', s.errors);
await s.close();
