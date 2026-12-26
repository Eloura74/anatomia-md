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
// Cas clinique a l'instant T (0 a nombre d'etapes), comme si on glissait la frise.
const at = async (id, T, open = true) => { if (open) await run(x => window.atlas.startPhysiology(x), id); await run(x => { const time = document.getElementById('physio-time'); time.value = x * 1000; time.dispatchEvent(new Event('input')); }, T); };
const CASES = ['infarctus', 'avc', 'fracture', 'calcul', 'pneumothorax', 'asthme', 'embolie'];
const shapes = () => run(() => window.atlas.viewer.parts.map(p => { const a = p.mesh.geometry.attributes.position.array; let h = 0; for (let i = 0; i < a.length; i += 7) h = (h * 31 + Math.round(a[i] * 1e6)) | 0; return h; }));
const settled = () => s.page.waitForFunction(() => { const mine = window.atlas.viewer, state = window.atlas.compareState(), arm = v => v.camera.position.clone().sub(v.controls.target); return state && arm(mine).distanceTo(arm(state.other)) < 1e-4; }, null, { timeout: 20000 });
const quit = () => s.page.click('#physio-quit');
const extras = () => run(() => window.atlas.viewer.scene.children.filter(o => o.isMesh && o.geometry.type === 'IcosahedronGeometry').map(o => o.position.toArray()));

for (const sex of ['m', 'f']) {
  test(`${sex} : chaque phase montre au moins une piece, et tout est remis en place`, async () => {
    if (sex === 'f') await toBody('f'); else await ready();
    const before = await run(() => window.atlas.viewer.scene.children.length);
    for (const id of ['irrigation', ...(sex === 'm' ? ['deglutition'] : []), ...CASES]) {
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

  test(`${sex} : chaque cas se deroule sans saut, et rend au modele sa forme exacte`, async () => {
    const before = await shapes();
    for (const id of CASES) {
      await at(id, 0.5);
      const steps = await run(() => document.getElementById('physio-ticks').children.length);
      // Tout ce qui est dessine ou deforme, juste avant et juste apres chaque changement d'etape.
      const state = () => run(() => {
        const out = [], { viewer } = window.atlas;
        const add = o => { if (!o.visible) return; o.updateWorldMatrix(true, false); out.push([o.uuid, ...o.matrixWorld.elements.slice(12, 15), o.scale.x]); };
        for (const o of viewer.scene.children) if (o.isMesh || o.isGroup) o.traverse(add);
        for (const p of viewer.parts) out.push([p.mesh.uuid, ...p.mesh.position.toArray(), p.mesh.scale.x, p.solid.userData.uniforms.uGlow.value.w]);
        return out;
      });
      await s.page.emulateMedia({ reducedMotion: 'reduce' }); // horloge arretee : seule la frise bouge
      for (let n = 1; n < steps; n++) {
        await at(id, n - 0.004, false); const a = new Map((await state()).map(([k, ...v]) => [k, v]));
        await at(id, n + 0.004, false);
        for (const [key, ...v] of await state()) { const w = a.get(key); if (w) v.forEach((x, k) => assert.ok(Math.abs(x - w[k]) < (k < 3 ? 0.006 : 0.06), `${id} etape ${n} : saut de ${Math.abs(x - w[k])}`)); }
      }
      await s.page.emulateMedia({ reducedMotion: 'no-preference' });
      await quit();
    }
    assert.deepEqual(await shapes(), before);
  });

  test(`${sex} : voir sain garde la place, la coupe se retire en quittant`, async () => {
    await at('infarctus', 4.5);
    const zone = () => run(() => { let a = 0; window.atlas.viewer.scene.children.forEach(o => { const c = o.visible && o.geometry?.attributes.color; if (c?.itemSize === 4) for (let i = 3; i < c.array.length; i += 4) a = Math.max(a, c.array[i]); }); return a; });
    assert.ok(await zone() > 0.5);
    await s.page.click('#physio-healthy');
    assert.equal(await zone(), 0);
    assert.equal(await s.page.locator('#physio-phase').textContent(), 'Des cellules meurent');
    await s.page.click('#physio-healthy');
    await s.page.click('#physio-cut');
    assert.ok(await run(() => window.atlas.viewer.plane.constant < 1 && window.atlas.viewer.style === 'classic'));
    await quit();
    assert.ok(await run(() => window.atlas.viewer.plane.constant > 10));
  });

  test(`${sex} : calcul, il suit l uretere et s arrete avant la vessie`, async () => {
    await at('calcul', 3.9);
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
    await at('infarctus', 3.95);
    const share = await run(() => {
      const area = (g, weight) => { const p = g.attributes.position.array, x = g.index.array; let s = 0; for (let t = 0; t < x.length; t += 3) { const [a, b, c] = [x[t] * 3, x[t + 1] * 3, x[t + 2] * 3], u = [0, 1, 2].map(k => p[b + k] - p[a + k]), v = [0, 1, 2].map(k => p[c + k] - p[a + k]); s += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2 * (weight ? +(weight[x[t] * 4 + 3] > 0.3) : 1); } return s; };
      const zone = window.atlas.viewer.scene.children.filter(o => o.isMesh && o.geometry.attributes.color?.itemSize === 4).reduce((s, o) => s + area(o.geometry, o.geometry.attributes.color.array), 0);
      const wall = window.atlas.viewer.parts.filter((p, i) => /^wall of heart$|^left ventricle$|^interventricular septum$|^right ventricle$/.test(window.atlas.meta.parts[i].en)).reduce((s, p) => s + area(p.mesh.geometry), 0);
      return zone / wall;
    });
    assert.ok(share > 0.05 && share < 0.5, `part ${share}`);
    await quit();
  });

  test(`${sex} : AVC, la lesion est a gauche`, async () => {
    await at('avc', 3.8);
    const sides = await run(() => window.atlas.viewer.scene.children.filter(o => o.isMesh && o.visible && o.geometry.attributes.color?.itemSize === 4).map(o => o.geometry.boundingSphere.center.x));
    assert.ok(sides.length >= 5 && sides.every(x => x > 0), sides.join());
    await quit();
  });

  test(`${sex} : fracture, toute la surface du tibia reste dans les deux fragments`, async () => {
    await at('fracture', 1.6);
    const got = await run(() => {
      const { viewer, meta } = window.atlas, bone = viewer.parts[meta.parts.findIndex(p => p.en === 'right tibia')];
      const area = (g, count) => { const p = g.attributes.position.array, x = g.index.array; let s = 0; for (let t = 0; t < count; t += 3) { const [a, b, c] = [x[t] * 3, x[t + 1] * 3, x[t + 2] * 3], u = [0, 1, 2].map(k => p[b + k] - p[a + k]), v = [0, 1, 2].map(k => p[c + k] - p[a + k]); s += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; } return s; };
      const pieces = viewer.scene.children.filter(o => o.userData.fragment && o.visible);
      return { hidden: !bone.mesh.visible, n: pieces.length, ratio: pieces.reduce((s, o) => s + area(o.geometry, o.geometry.groups[0].count), 0) / area(bone.mesh.geometry, bone.mesh.geometry.index.count) };
    });
    assert.ok(got.hidden); assert.equal(got.n, 2);
    assert.ok(Math.abs(got.ratio - 1) < 0.001, `surface ${got.ratio}`);
    await quit();
    assert.ok(await run(() => window.atlas.viewer.parts[window.atlas.meta.parts.findIndex(p => p.en === 'right tibia')].mesh.visible));
  });

  test(`${sex} : pneumothorax, seul le poumon droit s affaisse`, async () => {
    await at('pneumothorax', 2.95);
    const sizes = await run(() => window.atlas.viewer.parts.map((p, i) => ({ p, part: window.atlas.meta.parts[i] })).filter(({ part }) => part.cat === 11).map(({ p }) => [p.center.x, p.mesh.scale.x]));
    assert.ok(sizes.some(([x]) => x < 0) && sizes.every(([x, k]) => (x < 0 ? k < 0.7 : k > 0.95)), JSON.stringify(sizes));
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
