// Voyages et nouveaux cas : trajets dans les structures, reprise exacte apres exploration, onglets et questionnaires. Controles chiffres.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let s;
before(async () => { s = await session(); await s.load(); });
after(async () => { await s?.close(); });
const run = (fn, arg) => s.page.evaluate(fn, arg);
const ready = () => s.page.waitForFunction(() => window.atlas?.studio && !window.atlas.viewer.loading);
const toBody = async sex => { await run(x => { localStorage.setItem('anatomia.corps', x); localStorage.setItem('anatomia.corps.vu', '1'); }, sex); await s.page.reload(); await ready(); };
const slide = T => run(x => { const time = document.getElementById('physio-time'); time.value = x * 1000; time.dispatchEvent(new Event('input')); }, T);
const quit = () => run(() => document.getElementById('physio-quit').click());
const JOURNEYS = ['v-sang', 'v-aliments', 'v-urine', 'v-vue', 'v-geste', 'v-profondeur'];

for (const sex of ['m', 'f']) {
  test(`${sex} : la lueur reste pres d une structure montree, sauf passages annonces`, async t => {
    if (sex === 'f') await toBody('f'); else await ready();
    for (const id of JOURNEYS.slice(0, 5)) {
      await run(x => window.atlas.startPhysiology(x), id);
      const far = await run(id => {
        const { viewer, sceneNow } = window.atlas, { scene } = sceneNow(), steps = document.getElementById('physio-ticks').children.length;
        const points = viewer.parts.filter(p => p?.mesh.visible && !p.ghost).map(p => p.mesh.geometry.attributes.position);
        const out = [];
        for (let T = 0.05; T < steps; T += 0.05) {
          if (scene.dotted(T) || (id === 'v-vue' && T < 0.6)) continue; // la lumiere arrive de l'exterieur
          const at = scene.where(T); let best = 9;
          for (const p of points) for (let i = 0; i < p.count; i += 2) { const d = Math.hypot(p.getX(i) - at.x, p.getY(i) - at.y, p.getZ(i) - at.z); if (d < best) best = d; }
          out.push([+T.toFixed(2), +best.toFixed(4)]);
        }
        return out.sort((a, b) => b[1] - a[1]).slice(0, 4);
      }, id);
      t.diagnostic(`${id} ${JSON.stringify(far)}`);
      assert.ok(far.every(([, d]) => d < 0.04), `${id} ${JSON.stringify(far)}`);
      await quit();
    }
  });

  test(`${sex} : voyages, la camera suit sans saut et tout est remis en place`, async () => {
    const hash = () => run(() => window.atlas.viewer.parts.map(p => { const a = p.mesh.geometry.attributes.position.array; let h = 0; for (let i = 0; i < a.length; i += 7) h = (h * 31 + Math.round(a[i] * 1e6)) | 0; return h; }));
    const before = await hash(), children = await run(() => window.atlas.viewer.scene.children.length);
    for (const id of JOURNEYS) {
      await run(x => window.atlas.startPhysiology(x), id);
      const jump = await run(() => { const { scene } = window.atlas.sceneNow(), steps = document.getElementById('physio-ticks').children.length; let most = 0, last = null; for (let T = 0; T <= steps; T += 0.005) { const { target, dir, radius } = scene.pose(T), eye = target.clone().addScaledVector(dir, radius * 5); if (last) most = Math.max(most, eye.distanceTo(last) / radius); last = eye; } return most; });
      assert.ok(jump < 0.35, `${id} : ${jump} rayon par centieme d'etape`);
      await slide(1.5);
      await quit();
    }
    assert.deepEqual(await hash(), before);
    assert.ok(await run(() => window.atlas.viewer.scene.children.length) <= children + 1);
  });
}

test('s arreter en chemin, ouvrir une fiche, suivre un lien, reprendre au meme instant', async () => {
  await toBody('m');
  await run(() => window.atlas.startPhysiology('v-urine'));
  await slide(1.4);
  const box = await s.page.locator('#view').boundingBox();
  // On vise l'uretere : la lueur est au point vise par la camera.
  await s.page.waitForTimeout(3000);
  const spot = await run(() => { const { viewer, meta } = window.atlas, item = viewer.parts[meta.parts.findIndex(p => p.en === 'right kidney')], c = item.box.getCenter(viewer.camera.position.clone()).project(viewer.camera), r = viewer.canvas.getBoundingClientRect(); return [r.left + (c.x + 1) / 2 * r.width, r.top + (1 - c.y) / 2 * r.height]; });
  assert.ok(spot[0] > box.x && spot[1] > box.y);
  await s.page.mouse.click(...spot);
  assert.ok(await s.page.locator('#sheet').isVisible(), 'fiche ouverte');
  assert.ok(await s.page.locator('#physio-resume').isVisible());
  await s.page.locator('#near button').first().click(); // quitte le voyage
  assert.equal(await run(() => window.atlas.sceneNow() || null), null);
  await run(() => document.getElementById('physio-resume').click());
  await s.page.waitForFunction(() => window.atlas.sceneNow());
  const T = await run(() => window.atlas.sceneNow().T);
  assert.ok(Math.abs(T - 1.4) < 0.25, `reprise a ${T}`);
  await quit();
});

test('cas : comprendre, questions, resultat garde ; l etiquette et la mini-carte suivent', async () => {
  await run(() => window.atlas.startPhysiology('hernie'));
  await slide(3.8);
  await s.page.waitForTimeout(2500);
  assert.ok(await s.page.locator('.scene-note:not([hidden])').count() >= 1);
  assert.ok(await s.page.locator('#scene-map').isVisible());
  await s.page.click('#physio-tabs [data-tab="comprendre"]');
  assert.equal(await s.page.locator('#physio-learn h3').count(), 4);
  await s.page.click('#physio-tabs [data-tab="questions"]');
  for (let n = 0; n < 3; n++) {
    const good = await run(() => { const text = window.atlas.meta.physiology.find(p => p.id === 'hernie'), q = text.quiz.find(x => x.question === document.querySelector('#physio-ask h3').textContent); return q.right; });
    await s.page.locator('#physio-ask button', { hasText: good }).first().click();
    assert.match(await s.page.textContent('#physio-ask .answer'), /^Exact/);
    await s.page.click('#physio-ask .primary');
  }
  const saved = await run(() => JSON.parse(localStorage.getItem('anatomia.progression')).cases.hernie);
  assert.equal(saved.right, 3); assert.equal(saved.total, 3);
  await quit();
});

test('genou : le ligament se rompt, le tibia avance, puis chaque piece retrouve sa forme', async () => {
  const shape = () => run(() => window.atlas.studio.viewer.parts.map(p => { const a = p.mesh.geometry.attributes.position.array; let h = 0; for (let i = 0; i < a.length; i += 5) h = (h * 31 + Math.round(a[i] * 1e6)) | 0; return h; }));
  for (const id of ['ligament', 'arthrose']) {
    await run(x => window.atlas.startPhysiology(x), id);
    await quit();
    const before = await shape(), seen = () => run(() => window.atlas.studio.viewer.parts.map(p => p.mesh.visible).join()), shown = await seen();
    await run(x => window.atlas.startPhysiology(x), id);
    for (const T of [0.5, 2.9, 3.5, 4.6, 5.8]) await slide(T);
    assert.notDeepEqual(await shape(), before, id);
    await quit();
    assert.deepEqual(await shape(), before, id);
    assert.equal(await seen(), shown, `${id} : pieces rendues`);
  }
});

test('aucune erreur dans la console', () => assert.deepEqual(s.errors, []));
