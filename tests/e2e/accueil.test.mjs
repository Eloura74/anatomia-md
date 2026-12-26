// Accueil en quatre entrees, test de fluidite d'une minute, cadrage de la comparaison a trois tailles d'ecran.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let s;
before(async () => { s = await session(); await s.load(); });
after(async () => { await s?.close(); });
const run = (fn, arg) => s.page.evaluate(fn, arg);

test('accueil : une seule entree ouverte, chaque liste a sa place, choix garde', async () => {
  const panels = { explorer: '#btn-compare', mouvement: '#physio-list [data-physio="respiration"]', cliniques: '#clinic-list button', apprendre: '#btn-learn' };
  for (const [name, content] of Object.entries(panels)) {
    await s.page.click(`#home-tabs [data-home="${name}"]`);
    assert.ok(await s.page.locator(content).first().isVisible(), name);
    assert.equal(await s.page.locator('#welcome [role="tabpanel"]:not([hidden])').count(), 1);
    assert.equal(await s.page.locator('#home-tabs [aria-selected="true"]').count(), 1);
  }
  assert.equal(await s.page.locator('#clinic-list button').count(), 10);
  await s.page.keyboard.press('ArrowRight');
  assert.equal(await s.page.locator('#home-tabs [aria-selected="true"]').getAttribute('data-home'), 'explorer');
});

test('test de fluidite : cinq mesures, un resultat a copier, vue remise en place', async () => {
  const out = await run(() => window.atlas.runMinute(5));
  assert.equal(out.length, 5);
  assert.ok(out.every(r => r.fps > 0 && r.worst > 0), JSON.stringify(out));
  assert.match(await s.page.textContent('#perf-result'), /images\/s.*Vue de/s);
  assert.ok(await s.page.locator('#perf-copy').isVisible());
  assert.equal(await run(() => window.atlas.state.clip.axis), 0);
  assert.equal(await s.page.locator('#physio').isVisible(), false);
});

test('comparaison : sujets entiers dans le cadre, noms hors des vues, source du sujet affiche', async () => {
  for (const [width, height] of [[1366, 768], [1920, 1080], [390, 844]]) {
    await s.page.setViewportSize({ width, height });
    const seen = new Set();
    for (const topic of ['ensemble', 'squelette', 'digestif', 'bassin']) {
      await run(x => window.atlas.startCompare(x), topic);
      await s.page.waitForFunction(() => { const c = window.atlas.compareState(); return c && !window.atlas.viewer.flight && document.getElementById('compare-name-other').textContent === ''; });
      await s.page.waitForTimeout(700);
      const got = await run(() => {
        const mine = window.atlas.viewer, { other } = window.atlas.compareState();
        const edge = v => { const box = v.visibleBox(i => !v.parts[i].ghost), out = []; v.camera.updateMatrixWorld(); for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) out.push(v.camera.position.clone().set(x, y, z).project(v.camera)); return [Math.max(...out.map(p => Math.abs(p.x))), Math.max(...out.map(p => p.y)), Math.min(...out.map(p => p.y))]; };
        const rect = id => document.getElementById(id).getBoundingClientRect();
        return { a: edge(mine), b: edge(other), label: rect('compare-label-mine').bottom, top: rect('view').top, source: document.getElementById('compare-source').textContent };
      });
      for (const e of [got.a, got.b]) assert.ok(e[0] <= 1 && e[1] <= 1 && e[2] >= -1, `${width} ${topic} coupe ${e}`);
      assert.ok(got.label <= got.top + 1, `${width} : le nom recouvre la vue (${got.label} > ${got.top})`);
      if (topic === 'digestif') assert.doesNotMatch(got.source, /Pelvic|Bony/);
      seen.add(got.source);
    }
    assert.equal(seen.size, 4);
    await run(() => document.getElementById('compare-quit').click()); // rendu logiciel : deux vues en 1920 px saturent le clic simule
  }
});

test('aucune erreur dans la console', () => assert.deepEqual(s.errors, []));
