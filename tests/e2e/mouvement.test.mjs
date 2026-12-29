// Corps entier en mouvement, laboratoires du lycee, vitrine et page de presentation.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

const open = [];
const at = async (level, size = {}) => {
  const s = await session(size);
  open.push(s);
  await s.page.addInitScript(l => { if (!sessionStorage.getItem('pret')) { sessionStorage.setItem('pret', '1'); localStorage.setItem('anatomia.prefs', JSON.stringify({ quality: 'eco', still: 'simple', level: l })); localStorage.setItem('anatomia.intro', '1'); localStorage.setItem('anatomia.tutoriel', '{"vu":1}'); } }, level);
  await s.load();
  await s.page.waitForFunction(() => !window.atlas.viewer.loading);
  return { ...s, run: (fn, arg) => s.page.evaluate(fn, arg) };
};
after(async () => { for (const s of open) await s.close(); });
// Place d'un os a l'ecran du monde, os suivis compris.
const bone = (run, en) => run(name => {
  const { viewer: v, meta } = window.atlas, item = v.parts[meta.parts.findIndex(p => p.en === name)], { geometry } = item.mesh, s = item.mesh.skeleton, c = item.box.min.clone().add(item.box.max).multiplyScalar(0.5);
  if (item.mesh.isSkinnedMesh) c.applyMatrix4(s.bones[geometry.attributes.skinIndex.array[0]].matrixWorld);
  return [c.x, c.y, c.z];
}, en);
const seek = (run, v) => run(x => { const e = document.getElementById('physio-scrub'); e.value = x; e.dispatchEvent(new Event('input')); }, v);

test('marche : les pieds alternent, un pied touche toujours le sol, quitter rend le corps intact', async () => {
  const { page, run, errors } = await at('universite');
  const rest = await bone(run, 'right calcaneus'), sample = await run(() => Array.from(window.atlas.viewer.parts[300].mesh.geometry.attributes.position.array.slice(0, 30)));
  await run(() => window.atlas.startPhysiology('marche'));
  await page.locator('#physio').waitFor();
  assert.equal(await page.isVisible('#physio-scrub-box'), true);
  await seek(run, 0);
  const contact = await bone(run, 'right calcaneus'), other = await bone(run, 'left calcaneus');
  assert.ok(contact[2] > other[2] + 0.2, 'le pied droit est devant au contact');
  await seek(run, 500);
  assert.ok((await bone(run, 'left calcaneus'))[2] > (await bone(run, 'right calcaneus'))[2] + 0.2);
  for (const t of [0, 125, 250, 375, 500, 625, 750, 875]) { await seek(run, t); const low = Math.min((await bone(run, 'right calcaneus'))[1], (await bone(run, 'left calcaneus'))[1]); assert.ok(low < rest[1] + 0.06, `${t} : ${low}`); }
  await seek(run, 400);
  assert.ok(await run(() => { const { viewer: v, meta } = window.atlas; return v.parts[meta.parts.findIndex(p => p.en === 'right soleus')].solid.userData.uniforms.uGlow.value.w > 0.9; }));
  await page.click('#physio-quit');
  assert.equal(await run(() => window.atlas.viewer.parts.some(p => p?.mesh.isSkinnedMesh)), false);
  assert.deepEqual(await run(() => Array.from(window.atlas.viewer.parts[300].mesh.geometry.attributes.position.array.slice(0, 30))), sample);
  assert.equal(await run(() => window.atlas.viewer.floor.visible), true);
  assert.deepEqual(errors, []);
});
test('course et saut : les deux pieds quittent le sol', async () => {
  const { run, errors } = { ...open[0], run: (fn, arg) => open[0].page.evaluate(fn, arg) };
  const rest = (await bone(run, 'right calcaneus'))[1];
  await run(() => window.atlas.startPhysiology('saut'));
  await seek(run, 560);
  assert.ok((await bone(run, 'right calcaneus'))[1] > rest + 0.2);
  await run(() => window.atlas.startPhysiology('course'));
  await seek(run, 430);
  assert.ok(Math.min((await bone(run, 'right calcaneus'))[1], (await bone(run, 'left calcaneus'))[1]) > rest + 0.03);
  // Passer a une autre animation, puis lancer deux fois de suite : rien ne reste accroche.
  await run(() => Promise.all([window.atlas.startPhysiology('marche'), window.atlas.startPhysiology('vivant')]));
  assert.equal(await run(() => window.atlas.viewer.parts.some(p => p?.mesh.isSkinnedMesh)), false);
  await run(() => document.getElementById('physio-quit').click());
  assert.deepEqual(errors, []);
});
test('escalier, accroupi, tir : les pieds restent où ils doivent être ; rien ne reste dans la scène', async () => {
  const run = (fn, arg) => open[0].page.evaluate(fn, arg), before = await run(() => window.atlas.viewer.scene.children.length), rest = await bone(run, 'right calcaneus');
  await run(() => window.atlas.startPhysiology('accroupi'));
  const skull = async () => (await bone(run, 'occipital bone'))[1], high = await skull();
  await seek(run, 500);
  const low = await bone(run, 'right calcaneus');
  assert.ok(await skull() < high - 0.3, 'le corps descend');
  assert.ok(Math.hypot(low[1] - rest[1], low[2] - rest[2]) < 0.015, 'le talon ne bouge pas');
  await run(() => window.atlas.startPhysiology('escalier'));
  await seek(run, 0);
  assert.ok((await bone(run, 'right calcaneus'))[1] > (await bone(run, 'left calcaneus'))[1] + 0.1);
  await run(() => window.atlas.startPhysiology('tir'));
  await seek(run, 300); const back = (await bone(run, 'right calcaneus'))[2];
  await seek(run, 620); const forward = (await bone(run, 'right calcaneus'))[2], support = await bone(run, 'left calcaneus');
  assert.ok(forward > back + 0.8);
  assert.ok(Math.abs(support[2] - rest[2]) < 0.02);
  await run(() => document.getElementById('physio-quit').click());
  assert.equal(await run(() => window.atlas.viewer.scene.children.length), before);
  assert.deepEqual(open[0].errors, []);
});
test('mouvement joué : rubans, caméra et muscles vivent sans erreur', async () => {
  const { page, errors } = open[0], run = (fn, arg) => page.evaluate(fn, arg);
  for (const id of ['marche', 'escalier', 'tir']) {
    await run(i => window.atlas.startPhysiology(i, 1), id);
    const eye = await run(() => window.atlas.viewer.camera.position.toArray());
    await page.waitForTimeout(3000);
    await page.waitForFunction(e => window.atlas.viewer.camera.position.toArray().some((v, i) => Math.abs(v - e[i]) > 0.03), eye, { timeout: 60000 });
    assert.ok(await run(() => window.atlas.viewer.parts.some(p => p?.solid.userData.uniforms.uFlex.value > 0.5)), `${id} : muscles contractés`);
  }
  await run(() => document.getElementById('physio-quit').click());
  assert.equal(await run(() => window.atlas.viewer.parts.some(p => p?.solid.userData.uniforms.uFlex.value > 0)), false);
  assert.deepEqual(errors, []);
});
test('ouverture : du cœur au corps entier, un clic la passe, tout revient', async () => {
  const { page, errors } = open[0], run = (fn, arg) => page.evaluate(fn, arg);
  await run(() => window.atlas.reset());
  const shown = () => run(() => window.atlas.viewer.parts.filter(p => p?.mesh.visible).length), before = await shown();
  await run(() => window.atlas.setOpening());
  await run(() => window.atlas.openingFrame(0.5)); const early = await shown();
  await run(() => window.atlas.openingFrame(7)); const late = await shown();
  assert.ok(early < 20 && late > 700, `${early} puis ${late}`);
  assert.ok(await page.isVisible('#legal'), 'la source reste citée');
  await run(() => window.atlas.endOpening());
  assert.equal(await shown(), before);
  await run(() => { window.atlas.playOpening(); });
  await page.waitForTimeout(400);
  await page.mouse.click(300, 300);
  assert.equal(await page.locator('#opening').count(), 0);
  assert.equal(await shown(), before);
  assert.equal(await run(() => window.atlas.viewer.style), 'classic');
  assert.deepEqual(errors, []);
});
test('lycée : ses laboratoires à l’accueil, les fiches complètes, pas les écrans du collège', async () => {
  const { page, run, errors } = await at('lycee');
  assert.equal(await page.locator('#teen [data-activity]').count(), 7);
  assert.match(await run(() => window.atlas.concepts.find(c => c.en === 'right femur').fr), /^fémur droit$/);
  await page.click('#teen [data-activity="reflexe"]');
  await page.locator('#reflex-tap').waitFor();
  await page.click('#reflex-tap');
  await page.waitForFunction(() => window.atlas.labState()?.done === 1, null, { timeout: 150000 });
  assert.match(await page.textContent('#reflex-rows'), /50 m\/s : \d\d ms/);
  await page.locator('#lab-here .seg button', { hasText: 'sensitive' }).click();
  await page.click('#reflex-tap');
  await page.waitForFunction(() => window.atlas.labState()?.done === 2, null, { timeout: 150000 });
  assert.match(await page.textContent('#lab-here [role="status"]'), /n’atteint pas la moelle/);
  assert.deepEqual(errors, []);
});
test('lycée : questions, points à retenir, activité marquée faite', async () => {
  const { page, errors } = open.at(-1), lab = await page.evaluate(() => window.atlas.meta.levels.lycee.play.labs[0]);
  for (const q of lab.questions) await page.locator('#lab-quiz .answers button').getByText(q.right, { exact: true }).click();
  assert.equal(await page.locator('#lab-quiz li').count(), lab.keep.length);
  await page.locator('#cahier header button').click();
  assert.match(await page.textContent('#teen [data-activity="reflexe"]'), /fait/);
  assert.equal(await page.evaluate(() => window.atlas.viewer.parts.some(p => p?.mesh.isSkinnedMesh)), false);
  assert.deepEqual(errors, []);
});
test('lycée : glycémie, sarcomère, débit cardiaque', async () => {
  const { page, errors } = open.at(-1), run = (fn, arg) => page.evaluate(fn, arg);
  await run(() => window.atlas.openBench('glycemie'));
  const before = await run(() => window.atlas.labState().blood.glucose);
  await page.locator('#lab-here .row button').first().click();
  await page.waitForFunction(g => window.atlas.labState().blood.glucose > g + 0.1, before, { timeout: 90000 });
  await page.locator('#lab-here .seg button', { hasText: 'Type 1' }).click();
  assert.ok(await run(() => window.atlas.labState().blood.glucose) > 1.7);
  await run(() => window.atlas.openBench('sarcomere'));
  const long = await page.textContent('.measures dd');
  await run(() => { const e = document.getElementById('sarcomere-part'); e.value = 100; e.oninput(); });
  assert.notEqual(await page.textContent('.measures dd'), long);
  await run(() => window.atlas.openBench('effort'));
  assert.match(await page.textContent('#lab-here'), /Volume éjecté/);
  for (const id of ['cuisse', 'cerveau', 'squelette']) { await run(i => window.atlas.openSchema(i), id); await page.waitForFunction(() => !window.atlas.viewer.flight); await page.waitForTimeout(700); assert.equal(await page.locator('#schema-marks .behind').count(), 0, id); }
  assert.deepEqual(errors, []);
});
test('vitrine : elle s’enchaîne, garde la mention de licence, et rend la main à la première touche', async () => {
  const { page, run, errors } = { ...open[0], run: (fn, arg) => open[0].page.evaluate(fn, arg) };
  await run(() => { window.atlas.startVitrine(); });
  await page.waitForFunction(() => /pièce par pièce/.test(window.atlas.showing()?.title));
  assert.equal(await page.isVisible('#top'), false);
  assert.match(await page.textContent('#vitrine-note'), /CC BY-SA 2\.1/);
  await page.waitForFunction(() => window.atlas.showing()?.step === 1 && /marche/.test(window.atlas.showing().title), null, { timeout: 120000 });
  await page.waitForTimeout(900);
  await page.keyboard.press('Escape');
  assert.equal(await run(() => window.atlas.showing()), null);
  assert.equal(await page.isVisible('#top'), true);
  assert.equal(await run(() => window.atlas.viewer.parts.some(p => p?.mesh.isSkinnedMesh)), false);
  assert.deepEqual(errors, []);
});
test('primaire : le corps salue puis reprend sa place dès qu’on touche un monde', async () => {
  const { page, run, errors } = await at('primaire');
  await page.waitForFunction(() => window.atlas.viewer.parts.some(p => p?.mesh.isSkinnedMesh), null, { polling: 100 });
  await page.click('#kid-worlds [data-world="os"]');
  assert.equal(await run(() => window.atlas.viewer.parts.some(p => p?.mesh.isSkinnedMesh)), false);
  await run(() => window.atlas.startPhysiology('marche'));
  assert.equal(await page.textContent('#physio-phase'), 'Le talon se pose');
  assert.deepEqual(errors, []);
});
test('page de présentation : images, film, limites annoncées, rien ne déborde', async () => {
  const s = await session({ width: 390, height: 844 });
  open.push(s);
  await s.page.goto(`${s.base}presentation.html`);
  assert.ok(await s.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.equal(await s.page.evaluate(async () => { for (const i of document.images) { i.loading = 'eager'; await i.decode(); } return document.images.length; }), 4);
  assert.match(await s.page.textContent('body'), /pas encore été relus/);
  assert.deepEqual(s.errors, []);
});
