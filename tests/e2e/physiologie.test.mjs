// Animations de physiologie : phases, effets sur les pieces, retour a l'etat d'origine.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let s;
before(async () => { s = await session(); await s.load(); });
after(async () => { await s?.close(); });
const run = (fn, arg) => s.page.evaluate(fn, arg);
const visible = () => run(() => window.atlas.viewer.parts.filter(p => p && p.mesh.visible).length);

// Pieces encore modifiees par un effet : il ne doit en rester aucune apres avoir quitte.
const altered = viewer => run(where => {
  const v = where === 'studio' ? window.atlas.studio.viewer : window.atlas.viewer;
  return v.parts.filter(item => {
    if (!item) return false;
    const u = item.solid.userData.uniforms;
    return u.uGlow.value.w !== 0 || u.uFlow.value !== 0 || u.uAlpha.value !== 1
      || item.mesh.scale.x !== 1 || item.mesh.scale.y !== 1 || item.mesh.material.transparent !== !!item.ghost;
  }).length;
}, viewer);

test('le corps propose ses animations, chacune avec sa source', async () => {
  assert.equal(await s.page.locator('#physio-list button').count(), 12);
  assert.equal(await s.page.locator('#journey-list button').count(), 6);
  assert.equal(await s.page.locator('#motion-list button').count(), 13);
  const sources = await run(() => window.atlas.meta.physiology.map(p => p.source));
  assert.ok(sources.every(source => /OpenStax|StatPearls|AAPM&R|Mann et Hagy/.test(source)));
});

test('respiration : pieces isolees, avance phase par phase, puis tout revient', async () => {
  const before = await visible();
  await s.page.click('#tab-mouvement');
  await s.page.click('#physio-list [data-physio="respiration"]');
  await s.page.waitForSelector('#physio:not([hidden])');
  assert.ok(await visible() < before);
  assert.match(await s.page.textContent('#physio-title'), /1 sur 3/);
  await s.page.click('#physio-next');
  assert.match(await s.page.textContent('#physio-title'), /2 sur 3/);
  assert.match(await s.page.textContent('.meta:has(#physio-source)'), /non relu.*illustrative/);
  await s.page.click('#physio-quit');
  assert.equal(await s.page.locator('#physio').isHidden(), true);
  assert.equal(await visible(), before);
  assert.equal(await altered('body'), 0);
});

test('circulation : l artere pulmonaire est peinte en bleu, les veines pulmonaires en rouge', async () => {
  await run(() => window.atlas.startPhysiology('circulation'));
  const colors = await run(() => ['pulmonary artery', 'pulmonary vein'].map(en => {
    const i = window.atlas.meta.parts.findIndex((p, k) => p.en === en && window.atlas.viewer.parts[k]);
    const glow = window.atlas.viewer.parts[i].solid.userData.uniforms.uGlow.value;
    return glow.z > glow.x ? 'bleu' : 'rouge';
  }));
  assert.deepEqual(colors, ['bleu', 'rouge']);
  await s.page.keyboard.press('Escape');
  assert.equal(await altered('body'), 0);
});

test('digestion : quitter par une recherche arrete l animation', async () => {
  await run(() => window.atlas.startPhysiology('digestion'));
  await s.page.fill('#q', 'femur');
  await s.page.press('#q', 'Enter');
  assert.equal(await s.page.locator('#physio').isHidden(), true);
  assert.equal(await altered('body'), 0);
  await s.page.click('#btn-reset');
});

test('cycle cardiaque : ouvre le coeur, les valves changent d etat, rien ne reste apres', async () => {
  await run(() => window.atlas.startPhysiology('coeur'));
  await s.page.click('#physio-play');
  assert.equal(await run(() => window.atlas.studio.organ.id), 'coeur');
  assert.equal(await s.page.locator('#physio-trace').isVisible(), true);
  const open = () => run(() => {
    const i = window.atlas.studio.organ.parts.findIndex(p => /aortic_valve/.test(p.id));
    const glow = window.atlas.studio.viewer.parts[i].solid.userData.uniforms.uGlow.value;
    return glow.y > glow.x;
  });
  assert.equal(await open(), false);
  for (let i = 0; i < 3; i++) await s.page.click('#physio-next');
  assert.match(await s.page.textContent('#physio-phase'), /jection/);
  assert.equal(await open(), true);
  await s.page.click('#physio-quit');
  assert.equal(await altered('studio'), 0);
});

test('changer d organe arrete le cycle cardiaque', async () => {
  await run(() => window.atlas.startPhysiology('coeur'));
  await run(() => window.atlas.setMode('studio', 'foie'));
  await s.page.waitForSelector('#physio', { state: 'hidden' });
  await run(() => window.atlas.setMode('body'));
  assert.equal(await s.page.locator('#physio').isHidden(), true);
});

test('fiche musculaire : quatre rubriques, source citee, et fiche commune pour une partie', async () => {
  await run(() => window.atlas.setMode('body'));
  await run(() => window.atlas.choose(window.atlas.concepts.find(c => c.en === 'pectoralis major')));
  assert.deepEqual(await s.page.locator('#card .muscle dt').allTextContents(), ['Origine', 'Terminaison', 'Innervation', 'Action']);
  assert.match(await s.page.textContent('#card .source'), /Gray.*1918/);
  assert.match(await s.page.textContent('#card'), /non relu/);
  await run(() => window.atlas.choose(window.atlas.concepts.find(c => c.en === 'clavicular part of left pectoralis major')));
  assert.match(await s.page.textContent('#card'), /Fiche commune : Muscle grand pectoral/);
  // Une fiche corrigee cite la source moderne qui a servi.
  await run(() => window.atlas.choose(window.atlas.concepts.find(c => c.en === 'left fibularis brevis')));
  assert.match(await s.page.textContent('#card'), /éversion/);
  assert.match(await s.page.textContent('#card'), /Comparé par une IA, le 25\/12\/2026/);
});

test('aucune erreur dans la console', () => assert.deepEqual(s.errors, []));
