// Vaisseaux par organe, deglutition, cas cliniques et comparaison homme / femme, sur les deux corps. Controles chiffres.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let s;
before(async () => { s = await session(); await s.load(); });
after(async () => { await s?.close(); });
const run = (fn, arg) => s.page.evaluate(fn, arg);
const ready = () => s.page.waitForFunction(() => window.atlas?.studio && !window.atlas.viewer.loading);
const toBody = async sex => { await run(x => { localStorage.setItem('anatomia.corps', x); localStorage.setItem('anatomia.corps.vu', '1'); }, sex); await s.page.reload(); await ready(); };
// Va au bout d'une phase : les accessoires sont a leur place finale.
const phase = async (id, n) => { await run(([a, b]) => window.atlas.startPhysiology(a, b), [id, n]); await s.page.click('#physio-play'); };
const settled = () => s.page.waitForFunction(() => { const mine = window.atlas.viewer, state = window.atlas.compareState(), arm = v => v.camera.position.clone().sub(v.controls.target); return state && arm(mine).distanceTo(arm(state.other)) < 1e-4; }, null, { timeout: 20000 });
const quit = () => s.page.click('#physio-quit');
const extras = () => run(() => window.atlas.viewer.scene.children.filter(o => o.isMesh && o.geometry.type === 'IcosahedronGeometry').map(o => o.position.toArray()));

for (const sex of ['m', 'f']) {
  test(`${sex} : chaque phase montre au moins une piece, et tout est remis en place`, async () => {
    if (sex === 'f') await toBody('f'); else await ready();
    const before = await run(() => window.atlas.viewer.scene.children.length);
    for (const id of ['irrigation', ...(sex === 'm' ? ['deglutition'] : []), 'infarctus', 'avc', 'fracture', 'calcul']) {
      await run(x => window.atlas.startPhysiology(x), id);
      const count = await run(() => document.getElementById('physio-steps').children.length);
      for (let n = 0; n < count; n++) {
        const got = await run(() => ({ title: document.getElementById('physio-phase').textContent, solid: window.atlas.viewer.parts.filter(p => p?.mesh.visible && !p.ghost).length }));
        assert.ok(got.solid >= 1, `${id} ${got.title}`);
        await s.page.click('#physio-next');
      }
      await quit();
      const left = await run(() => ({ scene: window.atlas.viewer.scene.children.filter(o => !o.isPoints).length, kids: window.atlas.viewer.parts.reduce((n, p) => n + p.mesh.children.filter(c => c !== p.veil).length, 0) }));
      assert.ok(left.scene <= before, `${id} laisse des accessoires`);
      assert.equal(left.kids, 0, id);
    }
  });

  test(`${sex} : chaque organe a des vaisseaux du modele`, async () => {
    await run(() => window.atlas.startPhysiology('irrigation'));
    const count = await run(() => document.getElementById('physio-steps').children.length);
    assert.equal(count, sex === 'm' ? 8 : 9);
    for (let n = 0; n < count; n++) { assert.match(await s.page.locator('#physio-vessels').textContent(), /Dans ce modèle : \S/); await s.page.click('#physio-next'); }
    await quit();
  });

  test(`${sex} : calcul, il suit l uretere et s arrete avant la vessie`, async () => {
    await phase('calcul', 3);
    const [stone] = await extras();
    const near = await run(at => {
      const { viewer, meta } = window.atlas, item = viewer.parts[meta.parts.findIndex(p => p.en === 'right ureter')], p = item.mesh.geometry.attributes.position;
      let best = 9; for (let i = 0; i < p.count; i++) best = Math.min(best, Math.hypot(p.getX(i) - at[0], p.getY(i) - at[1], p.getZ(i) - at[2]));
      return { best, low: item.box.min.y, high: item.box.max.y, right: item.center.x };
    }, stone);
    assert.ok(near.best < 0.008, `a ${near.best} m de l'uretere`);
    assert.ok(stone[1] < near.low + (near.high - near.low) * 0.2, 'en bas de l uretere');
    assert.ok(near.right < 0, 'cote droit du sujet');
    await quit();
  });

  test(`${sex} : infarctus, le territoire est une partie seulement de la paroi`, async () => {
    await phase('infarctus', 2);
    const share = await run(() => {
      let zone = 0, wall = 0;
      for (const p of window.atlas.viewer.parts) { const z = p.mesh.children.find(c => c.geometry.attributes.color?.itemSize === 4); if (z) { zone += z.geometry.index.count; wall += p.mesh.geometry.index.count; } }
      return zone / wall;
    });
    assert.ok(share > 0.05 && share < 0.5, `part ${share}`);
    await quit();
  });

  test(`${sex} : AVC a gauche, signes a droite`, async () => {
    await phase('avc', 3);
    const sides = await run(() => { const out = { brain: [], limb: [] }; window.atlas.viewer.parts.forEach((p, i) => { const part = window.atlas.meta.parts[i], glow = p.solid.userData.uniforms.uGlow.value.w; if (!p.mesh.visible || !glow) return; if (part.layer === 5) out.brain.push(p.center.x); else if (part.layer < 3) out.limb.push(p.center.x); }); return out; });
    assert.ok(sides.brain.length > 5 && sides.brain.every(x => x > 0), 'encephale a gauche');
    assert.ok(sides.limb.length > 1 && sides.limb.every(x => x < 0), 'membre a droite');
    await quit();
  });

  test(`${sex} : fracture, tous les triangles du tibia restent dans les deux fragments`, async () => {
    await phase('fracture', 1);
    const got = await run(() => { const { viewer, meta } = window.atlas, bone = viewer.parts[meta.parts.findIndex(p => p.en === 'right tibia')], pieces = viewer.scene.children.filter(o => o.isMesh && o.visible && o.material === bone.mesh.material); return { hidden: !bone.mesh.visible, all: bone.mesh.geometry.index.count, parts: pieces.map(p => p.geometry.index.count) }; });
    assert.ok(got.hidden);
    assert.equal(got.parts.length, 2);
    assert.equal(got.parts[0] + got.parts[1], got.all);
    await quit();
  });

  test(`${sex} : comparaison, meme angle et meme echelle, sujets complets`, async () => {
    for (const topic of ['ensemble', 'squelette', 'bassin', 'genital', 'coeur', 'digestif', 'urinaire']) {
      await run(x => window.atlas.startCompare(x), topic);
      await s.page.waitForFunction(() => document.getElementById('compare-name-other').textContent === '' && !window.atlas.viewer.flight);
      // Le rendu logiciel est lent : on attend que la seconde vue ait rejoint la premiere.
      await settled();
      const got = await run(() => {
        const mine = window.atlas.viewer, { other } = window.atlas.compareState(), arm = v => v.camera.position.clone().sub(v.controls.target).toArray(), full = v => v.parts.filter(p => p?.mesh.visible && !p.ghost).length;
        const inside = v => { const box = v.visibleBox(i => !v.parts[i].ghost), c = box.getCenter(v.camera.position.clone()).project(v.camera); return Math.max(Math.abs(c.x), Math.abs(c.y)); };
        return { a: arm(mine), b: arm(other), full: [full(mine), full(other)], off: [inside(mine), inside(other)], fov: [mine.camera.fov, other.camera.fov] };
      });
      got.a.forEach((x, k) => assert.ok(Math.abs(x - got.b[k]) < 1e-3, `${topic} : camera ${x} ${got.b[k]}`));
      assert.equal(got.fov[0], got.fov[1]);
      assert.ok(got.full.every(n => n >= (topic === 'urinaire' ? 4 : 1)), `${topic} ${got.full}`);
      assert.ok(got.off.every(x => x < 0.45), `${topic} hors cadre ${got.off}`);
    }
    // La seconde vue mene a son tour.
    const box = await s.page.locator('#compare-view').boundingBox();
    await s.page.mouse.move(box.x + box.width / 2, box.y + 60); await s.page.mouse.down(); await s.page.mouse.move(box.x + box.width / 2 + 90, box.y + 80, { steps: 5 }); await s.page.mouse.up();
    await settled();
    const gap = await run(() => { const mine = window.atlas.viewer, { other, lead } = window.atlas.compareState(); return { lead, d: mine.camera.position.clone().sub(mine.controls.target).distanceTo(other.camera.position.clone().sub(other.controls.target)) }; });
    assert.equal(gap.lead, 'other');
    assert.ok(gap.d < 0.02, `ecart ${gap.d}`);
    await s.page.click('#compare-quit');
    assert.equal(await s.page.locator('#compare-view').isVisible(), false);
    assert.ok(await run(() => window.atlas.viewer.parts.filter(p => p.mesh.visible).length) > 100);
  });
}

test('homme seulement : la deglutition eleve l os hyoide, puis le bol descend l oesophage', async () => {
  await toBody('m');
  const hyoid = () => run(() => { const { viewer, meta } = window.atlas; return viewer.parts[meta.parts.findIndex(p => p.en === 'hyoid bone')].mesh.position.toArray(); });
  const heights = [];
  for (let n = 0; n < 4; n++) { await phase('deglutition', n); heights.push((await extras())[0][1]); if (n === 2) { const [, y, z] = await hyoid(); assert.ok(y > 0.01 && z > 0.005); } await quit(); }
  assert.ok(heights[2] < heights[1] && heights[3] < heights[2] - 0.15, heights.join());
  assert.ok((await hyoid()).every(x => Math.abs(x) < 1e-9));
});

test('fiche du rein : raccourci vers ses vaisseaux', async () => {
  await run(() => window.atlas.choose(window.atlas.concepts.find(c => c.en === 'left kidney')));
  await s.page.click('#act-vessels');
  assert.equal(await s.page.locator('#physio-phase').textContent(), 'Les reins');
  await quit();
});

test('aucune erreur dans la console', () => assert.deepEqual(s.errors, []));
