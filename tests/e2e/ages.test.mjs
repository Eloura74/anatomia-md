// Ecrans par age : mondes, carnet et jeux du primaire ; enquetes, labo et schemas du college ; universite inchangee.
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
const settled = page => page.waitForFunction(() => !window.atlas.viewer.flight);

test('primaire : un écran à lui, sept mondes, l’outillage des grands caché, la source toujours citée', async () => {
  const { page, run } = await at('primaire');
  for (const id of ['top', 'dock', 'systems', 'info']) assert.equal(await page.isVisible(`#${id}`), false, id);
  assert.equal(await page.isVisible('#legal'), true);
  assert.equal(await page.locator('#kid-worlds button').count(), 7);
  const seen = new Set();
  for (const id of ['os', 'coeur', 'respirer', 'manger', 'cerveau', 'muscles']) {
    await page.click(`#kid-worlds [data-world="${id}"]`);
    seen.add(await page.textContent('#kid-text'));
    assert.ok(await run(() => window.atlas.viewer.parts.some(p => p && p.mesh.visible && !p.ghost)), id);
  }
  assert.equal(seen.size, 6);
});
test('primaire : toucher un os ouvre sa bulle et remplit le carnet', async () => {
  const { page, run, errors } = open[0];
  const at = (fn, arg) => page.evaluate(fn, arg);
  await page.click('#kid-worlds [data-world="os"]');
  await settled(page); await page.waitForTimeout(400);
  const spot = await at(() => { const { viewer: v, meta } = window.atlas, r = v.canvas.getBoundingClientRect(), i = meta.parts.findIndex(p => p.en === 'right femur'), b = v.parts[i].box; const p = v.project(b.min.clone().add(b.max).multiplyScalar(0.5)); return { x: r.left + p.x, y: r.top + p.y }; });
  await page.mouse.click(spot.x, spot.y);
  await page.waitForFunction(() => /fémur/.test(document.getElementById('kid-title').textContent));
  assert.match(await page.textContent('#kid-count'), /^1 sur \d+$/);
  await page.click('#kid-album');
  await page.locator('#album canvas').first().waitFor();
  await page.locator('#album button', { hasText: 'Fermer' }).click();
  await page.click('#kid-back');
  assert.match(await page.textContent('#kid-text'), /squelette/);
  assert.deepEqual(errors, []);
});
test('primaire : ranger les organes en les faisant glisser, puis étoiles', async () => {
  const { page, errors } = open[0];
  await page.click('#kid-play');
  await page.click('#games [data-game="ranger"]');
  await settled(page); await page.waitForTimeout(500);
  const drag = async bad => {
    const move = await page.evaluate(off => {
      const { viewer: v, gameState } = window.atlas, p = gameState().pieces.find(x => !x.home), r = v.canvas.getBoundingClientRect(), from = v.project(p.center.clone().add(p.at)), goal = p.center.clone(); goal.z += p.at.z; goal.x += off; const to = v.project(goal);
      return { name: p.name, from: [r.left + from.x, r.top + from.y], to: [r.left + to.x, r.top + to.y] };
    }, bad);
    await page.mouse.move(...move.from); await page.mouse.down(); await page.mouse.move(...move.to, { steps: 5 }); await page.mouse.up();
    await page.waitForTimeout(900);
    return page.evaluate(name => window.atlas.gameState()?.pieces.find(p => p.name === name).home, move.name);
  };
  assert.equal(await drag(0.2), false); // lache a cote : l'organe retourne a sa place d'attente
  for (let n = 0; n < 8; n++) assert.equal(await drag(0), true, `organe ${n}`);
  assert.match(await page.textContent('#kid-title'), /Bravo/);
  assert.equal(await page.locator('#kid-game .won').count(), 3);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('anatomia.jeux')).ranger), 3);
  assert.deepEqual(errors, []);
});
test('primaire : vrai ou faux, dans l’ordre, cherche et trouve vont jusqu’au bout', async () => {
  const { page, errors } = open[0], run = (fn, arg) => page.evaluate(fn, arg);
  await run(() => window.atlas.startGame('vrai'));
  for (let n = 0; n < 8; n++) {
    const right = await run(() => window.atlas.meta.levels.primaire.play.facts.find(f => f.text === document.getElementById('kid-text').textContent).right);
    await page.click(`#kid-game .${right}`); await page.click('#kid-game .go');
  }
  assert.match(await page.textContent('#kid-text'), /8 bonnes réponses sur 8/);
  await run(() => window.atlas.startGame('ordre'));
  const steps = await run(() => window.atlas.meta.levels.primaire.play.orders.find(o => o.title === document.getElementById('kid-title').textContent).steps);
  await page.locator('#kid-game ol button', { hasText: steps[1] }).click();
  for (const s of steps) await page.locator('#kid-game ol button').getByText(s, { exact: true }).click();
  assert.equal(await page.locator('#kid-game .won').count(), 3);
  await run(() => window.atlas.startGame('chercher'));
  for (let n = 0; n < 6; n++) {
    await run(() => { const { concepts, gameState, viewer: v } = window.atlas, title = document.getElementById('kid-text').textContent.replace(' !', ''), c = concepts.find(x => x.main && x.card?.title === title), i = c.els.find(k => v.parts[k]); gameState().pick({ index: i, point: v.parts[i].box.min.clone() }); });
    assert.equal(await page.textContent('#kid-title'), 'Oui !');
    await page.click('#kid-game .go');
  }
  assert.match(await page.textContent('#kid-title'), /Bravo/);
  await page.locator('#kid-back').click();
  assert.equal(await run(() => window.atlas.gameState()), null);
  assert.deepEqual(errors, []);
});
test('primaire : après une animation on revient à son monde ; « Adulte » mène au choix du niveau', async () => {
  const { page, errors } = open[0];
  await page.click('#kid-worlds [data-world="manger"]');
  await page.locator('#kid-films button').first().click();
  await page.locator('#physio').waitFor();
  assert.equal(await page.isVisible('#kid-bubble'), false);
  await page.click('#physio-quit');
  await page.locator('#kid-bubble').waitFor();
  assert.match(await page.textContent('#kid-text'), /manges/);
  await page.click('#kid-adult');
  assert.equal(await page.isVisible('#level-pick'), true);
  assert.deepEqual(errors, []);
});
test('primaire sur téléphone : rien ne déborde, la bulle et les mondes ne se couvrent pas', async () => {
  const { page, errors } = await at('primaire', { width: 390, height: 844, touch: true });
  const box = id => page.locator(id).boundingBox();
  const bubble = await box('#kid-bubble'), worlds = await box('#kid-worlds'), legal = await box('#legal'), tools = await box('#kid-tools');
  assert.ok(bubble.y + bubble.height <= worlds.y + 1); assert.ok(legal.y >= tools.y + tools.height - 1);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
});
test('collège : une enquête du début à la conclusion', async () => {
  const { page, run, errors } = await at('college');
  assert.equal(await page.locator('#teen [data-activity]').count(), 11);
  const q = await run(() => window.atlas.meta.levels.college.play.inquiries.find(x => x.id === 'coeurdouble'));
  await page.click('#teen [data-activity="coeurdouble"]');
  await page.locator('#cahier .answers button').first().click();
  for (let n = 0; n < 3; n++) {
    await page.locator('#cahier .clues button').nth(n).click();
    await page.locator('#cahier .answers button').getByText(q.clues[n].wrong[0], { exact: true }).click();
    assert.match(await page.textContent('#cahier .hint'), /Observe encore/);
    await page.locator('#cahier .answers button').getByText(q.clues[n].right, { exact: true }).click();
    await page.locator('#cahier button.primary').click();
  }
  await run(() => { const b = [...document.querySelectorAll('#cahier button')].find(x => /conclu/i.test(x.textContent)); b?.click(); });
  assert.ok(await page.locator('#cahier .gaps select').count() >= 2);
  assert.deepEqual(errors, []);
});
test('collège : le labo de l’effort accélère le cœur et la respiration, note une mesure', async () => {
  const s = open.at(-1), { page, errors } = s;
  await page.evaluate(() => window.atlas.openLab());
  const before = await page.evaluate(() => ({ ...window.atlas.labState() }));
  await page.locator('#lab-here button', { hasText: 'Sprint' }).click();
  await page.waitForFunction(h => window.atlas.labState().heart > h + 30, before.heart, { timeout: 60000 });
  assert.ok((await page.evaluate(() => window.atlas.labState().breath)) > before.breath + 5);
  await page.locator('#lab-here button', { hasText: 'Noter' }).click();
  assert.ok(await page.locator('#lab-here td').count() >= 3);
  assert.deepEqual(errors, []);
});
test('collège : légender un schéma, se tromper, corriger, réussir', async () => {
  const { page, errors } = open.at(-1);
  for (const id of ['digestif', 'respiratoire', 'squelette', 'muscles', 'cerveau']) {
    await page.evaluate(i => window.atlas.openSchema(i), id);
    await settled(page); await page.waitForTimeout(700);
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('#schema-marks button')].filter(b => /translate/.test(b.style.transform)).length), await page.locator('#cahier .slots li').count(), id);
    assert.equal(await page.locator('#schema-marks .behind').count(), 0, `${id} : repère caché`);
  }
  await page.evaluate(() => window.atlas.openSchema('digestif'));
  const names = await page.evaluate(() => { const { meta, concepts } = window.atlas, s = meta.levels.college.play.schemas.find(x => x.id === 'digestif'); return s.names.map(n => concepts.find(c => c.main && c.card && (c.en === n || c.card.names.includes(n))).card.title); });
  const fill = async list => { for (const n of list) await page.locator('#cahier .chips button').getByText(n, { exact: true }).click(); await page.locator('#cahier button', { hasText: 'Vérifier' }).click(); };
  await fill([names[1], names[0], ...names.slice(2)]);
  assert.match(await page.textContent('#cahier .hint[role]'), /3 sur 5/);
  await page.locator('#cahier button', { hasText: 'Effacer' }).click();
  await fill(names.slice(0, 2));
  assert.match(await page.textContent('#cahier .hint[role]'), /tout est juste/);
  assert.deepEqual(errors, []);
});
test('collège : l’appareil génital est absent de l’accueil, présent si on le cherche', async () => {
  const { page } = open.at(-1);
  const seen = en => page.evaluate(n => { const { viewer: v, meta } = window.atlas, i = meta.parts.findIndex(p => p.en === n); return !!v.parts[i]?.mesh.visible && !v.parts[i].ghost; }, en);
  await page.evaluate(() => window.atlas.reset());
  assert.equal(await seen('right testis'), false);
  await page.evaluate(() => { const { choose, concepts } = window.atlas; choose(concepts.find(c => c.en === 'right testis')); });
  assert.equal(await seen('right testis'), true);
});
test('université : aucun écran d’âge', async () => {
  const { page, run, errors } = await at('universite');
  assert.equal(await page.locator('#kid, #teen, #btn-activities, #cahier').count(), 0);
  assert.equal(await run(() => window.atlas.viewer.parts[window.atlas.meta.parts.findIndex(p => p.en === 'right testis')].mesh.visible), true);
  assert.deepEqual(errors, []);
});
