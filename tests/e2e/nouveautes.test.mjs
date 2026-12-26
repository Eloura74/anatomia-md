// Rendus holographiques, palette, dissection, cours, notes, revision, dessin.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { session } from './parcours.mjs';

let s;
before(async () => { s = await session(); await s.load(); });
after(async () => { await s?.close(); });
const run = (fn, arg) => s.page.evaluate(fn, arg);
const visible = () => run(() => window.atlas.viewer.parts.filter(p => p && p.mesh.visible).length);
const find = async name => { await s.page.fill('#q', name); await s.page.press('#q', 'Enter'); };
const closeDialogs = () => run(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));

test('hologramme : bouton, touche O, memorisation et retour au classique', async () => {
  await s.page.click('#btn-holo');
  assert.deepEqual(await run(() => [document.documentElement.dataset.render, window.atlas.viewer.style]), ['holo', 'holo']);
  await run(() => window.atlas.setMode('studio', 'coeur'));
  assert.equal(await run(() => window.atlas.studio.viewer.style), 'holo');
  await run(() => window.atlas.setMode('body'));
  await s.page.locator('body').press('o');
  assert.equal(await run(() => window.atlas.viewer.style), 'classic');
});

test('rayons X puis clic : la piece reste selectionnable', async () => {
  await run(() => window.atlas.prefs.set('render', 'xray'));
  const box = await s.page.locator('#view').boundingBox();
  await s.page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.33);
  assert.ok(await run(() => window.atlas.state.selection.size) > 0);
  await run(() => window.atlas.prefs.set('render', 'classic'));
  await s.page.click('#btn-reset');
});

test('projections : entrer, retourner, sortir avec Echap', async () => {
  for (const kind of ['pyramid', 'anaglyph']) {
    await s.page.click('#btn-look');
    await s.page.click(`[data-projection="${kind}"]`);
    assert.equal(await run(() => window.atlas.viewer.projection), kind);
    if (kind === 'pyramid') {
      await s.page.click('#projection-flip');
      assert.equal(await run(() => window.atlas.viewer.flat.apexDown), false);
    }
    await s.page.keyboard.press('Escape');
    assert.deepEqual(await run(() => [window.atlas.viewer.projection, window.atlas.viewer.style]), [null, 'classic']);
  }
});

test('repere d orientation : voir de droite', async () => {
  await s.page.click('#compass [aria-label="Droite du sujet"]');
  await s.page.waitForFunction(() => window.atlas.viewer.camera.position.x < -1.5);
});

test('palette : une action et une structure', async () => {
  await s.page.keyboard.press('Control+k');
  await s.page.fill('#palette-input', 'squelette');
  await s.page.keyboard.press('Enter');
  assert.equal(await run(() => window.atlas.state.layers[1]), 2);
  await s.page.click('#btn-commands');
  await s.page.fill('#palette-input', 'foie');
  await s.page.locator('#palette-list li', { hasText: 'Organe' }).first().click();
  await s.page.waitForFunction(() => window.atlas.studio.organ?.id === 'foie');
  await run(() => window.atlas.setMode('body'));
  await s.page.click('#btn-reset');
});

test('dissection : le curseur retire les systemes', async () => {
  await s.page.click('#btn-dissect');
  await s.page.fill('#dissect', '8');
  assert.equal(await s.page.textContent('#dissect-name'), 'Squelette seul');
  const bones = await visible();
  await s.page.fill('#dissect', '2');
  assert.ok(await visible() > bones);
  await s.page.click('#btn-reset');
});

test('dissection a la souris : le panneau reste ouvert, scalpel et couche visible retirent', async () => {
  const hidden = () => run(() => window.atlas.state.hidden.size);
  const open = () => s.page.isVisible('#pop-dissect');
  await s.page.click('#btn-dissect');
  // Un vrai glissement : l'ancien defaut refermait le panneau des que le doigt touchait le curseur.
  const bar = await s.page.locator('#dissect').boundingBox(), y = bar.y + bar.height / 2;
  await s.page.mouse.move(bar.x + 4, y);
  await s.page.mouse.down();
  await s.page.mouse.move(bar.x + bar.width - 1, y, { steps: 6 });
  await s.page.mouse.up();
  assert.ok(await open());
  assert.equal(await s.page.textContent('#dissect-name'), 'Squelette seul');
  await s.page.mouse.click(bar.x + 2, y);
  assert.equal(await s.page.textContent('#dissect-name'), 'Corps entier');

  await s.page.click('#dissect-scalpel');
  const target = await run(() => {
    const { viewer } = window.atlas, box = viewer.canvas.getBoundingClientRect();
    for (let dy = 0; dy < 200; dy += 7) {
      const x = box.left + box.width / 2, y = box.top + box.height / 2 - dy;
      if (document.elementFromPoint(x, y) === viewer.canvas && viewer.pick(x, y)) return { x, y };
    }
  });
  await s.page.mouse.click(target.x, target.y);
  assert.ok(await open());
  const one = await hidden();
  assert.ok(one >= 1);
  assert.match(await s.page.textContent('#dissect-status'), /^Retiré/);
  await s.page.click('#dissect-peel');
  assert.ok(await hidden() > one);
  await s.page.click('#dissect-undo');
  assert.equal(await hidden(), one);
  await s.page.click('#dissect-restore');
  assert.equal(await hidden(), 0);
  await s.page.click('#btn-dissect');
  assert.equal(await run(() => document.body.classList.contains('scalpel')), false);
  await s.page.click('#btn-reset');
});

test('favori et note : conserves apres rechargement', async () => {
  await find('femur');
  await s.page.click('#note-favorite');
  await s.page.fill('#note-text', 'a revoir');
  await s.load();
  assert.equal(await s.page.locator('#favorites button').count(), 1);
  await s.page.click('#tab-explorer');
  await s.page.click('#favorites button');
  assert.equal(await s.page.inputValue('#note-text'), 'a revoir');
  await s.page.click('#btn-reset');
});

test('revision : une erreur revient, une reussite l eloigne', async () => {
  await run(() => window.atlas.startQuiz('name'));
  // On repond jusqu'a commettre une erreur : la bonne reponse est alors marquee par la page.
  let wrong = null;
  for (let question = 0; question < 10 && !wrong; question++) {
    await s.page.click('#quiz-choices button >> nth=0');
    const good = await s.page.textContent('#quiz-choices button.right');
    if (await s.page.locator('#quiz-choices button.wrong').count()) wrong = good;
    else await s.page.click('#quiz-next');
  }
  assert.ok(wrong, 'dix reponses justes au hasard');
  await s.page.click('#quiz-quit');
  assert.match(await s.page.textContent('#btn-revision'), /\(1\)/);
  await s.page.click('#tab-apprendre');
  await s.page.click('#btn-revision');
  const texts = await s.page.locator('#quiz-choices button').allTextContents();
  assert.ok(texts.includes(wrong));
  await s.page.locator('#quiz-choices button').nth(texts.indexOf(wrong)).click();
  await s.page.click('#quiz-quit');
  assert.equal(await s.page.isHidden('#btn-revision'), true);
});

test('cours : composer, presenter, partager par lien', async () => {
  await s.page.click('#btn-lessons');
  await run(() => window.atlas.preset(window.atlas.PRESETS[1]));
  await s.page.click('#lesson-add');
  await run(() => window.atlas.setMode('studio', 'reins'));
  await s.page.click('#lesson-add');
  await s.page.fill('#lesson-steps li:nth-child(2) textarea', '<img src=x onerror=alert(1)> Le rein');
  assert.equal(await s.page.locator('#lesson-steps li').count(), 2);

  await s.page.click('#lesson-present');
  await s.page.waitForFunction(() => !document.body.classList.contains('studio') && window.atlas.state.layers[1] === 2);
  assert.equal(await run(() => window.atlas.state.tour), null);
  await s.page.keyboard.press('ArrowRight');
  await s.page.waitForFunction(() => window.atlas.studio.organ?.id === 'reins' && document.body.classList.contains('studio'));
  assert.match(await s.page.textContent('#lecture-text'), /<img/);
  assert.equal(await s.page.locator('#lecture img').count(), 0);
  await s.page.keyboard.press('Escape');

  await s.page.click('#lesson-share');
  await s.page.waitForFunction(() => document.querySelector('#share-url').value.includes('#m=s'));
  const url = await s.page.inputValue('#share-url');
  assert.match(url, /#m=s&d=/);
  await closeDialogs();
  // Un autre appareil : memoire vide, le lien reconstruit le cours.
  await run(() => localStorage.removeItem('anatomia.lessons'));
  await s.page.goto('about:blank');
  await s.load('#' + url.split('#')[1]);
  await s.page.waitForSelector('#lesson-steps li >> nth=1');
  await s.page.click('#lesson-close');
});

test('cours : un fichier ou un lien piege est refuse sans casse', async () => {
  await s.page.goto('about:blank');
  await s.load('#m=s&d=pas-un-cours');
  await s.page.waitForFunction(() => document.querySelector('#toast').textContent.includes('illisible'));
});

test('dessin : une trace puis fermeture', async () => {
  await s.load();
  await s.page.click('#dock [data-annotate]');
  await s.page.mouse.move(500, 300);
  await s.page.mouse.down();
  await s.page.mouse.move(600, 350, { steps: 5 });
  await s.page.mouse.up();
  await s.page.waitForFunction(() => {
    const c = document.querySelector('#annotate');
    return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v > 0);
  });
  await s.page.keyboard.press('Escape');
  assert.equal(await s.page.isHidden('#annotate'), true);
});

test('aucune erreur dans la console', () => {
  assert.deepEqual(s.errors, []);
});
