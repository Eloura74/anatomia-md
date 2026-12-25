// Examen : le professeur compose dans l'interface, un eleve sur telephone repond, les notes sont exportees.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createClassServer } from '../../scripts/classe-server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let browser, server, teacher, pupil;
const errors = [];
const shots = process.env.CAPTURES; // dossier facultatif pour regarder le rendu

async function open(hash, viewport) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  await context.addInitScript(() => { try { localStorage.setItem('anatomia.prefs', '{"quality":"eco"}'); } catch {} });
  const page = await context.newPage();
  page.on('console', m => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  page.on('pageerror', e => errors.push('PAGE ' + String(e).slice(0, 300)));
  page.setDefaultTimeout(240_000);
  await page.goto(`http://localhost:${server.server.address().port}/${hash}`);
  await page.waitForFunction(() => window.atlas && window.atlas.studio && !window.atlas.viewer.loading);
  return page;
}
const shot = (page, name) => (shots ? page.screenshot({ path: `${shots}/${name}.png` }) : null);
const choose = (page, en) => page.evaluate(name => window.atlas.choose(window.atlas.concepts.find(c => c.en === name)), en);
const count = () => teacher.locator('#exam-questions li').count();
const added = async n => teacher.waitForFunction(k => document.querySelectorAll('#exam-questions li').length === k, n);

before(async () => {
  server = createClassServer({ token: 'cle-d-essai' });
  await new Promise(done => server.server.listen(0, done));
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  teacher = await open('#prof=cle-d-essai', { width: 1440, height: 860 });
  pupil = await open(`#classe=${server.room.code}`, { width: 390, height: 800 });
});
after(async () => { await browser?.close(); server.server.closeAllConnections(); server.server.close(); });

test('le professeur compose les cinq types de question', async () => {
  await teacher.click('#classe-exam-open');
  await teacher.fill('#exam-title', 'Controle 1');
  // Sans structure choisie, rien n'est ajoute.
  await teacher.click('[data-add="find3d"]');
  assert.equal(await count(), 0);

  await choose(teacher, 'pectoralis major');
  await teacher.waitForTimeout(1500);
  await teacher.click('[data-add="find3d"]');
  await added(1);
  await teacher.click('[data-add="name3d"]');
  await added(2);
  await teacher.selectOption('#exam-mode', 'typed');
  await choose(teacher, 'soleus');
  await teacher.waitForTimeout(1500);
  await teacher.click('[data-add="name3d"]');
  await added(3);

  await choose(teacher, 'liver');
  await teacher.click('#btn-slices');
  await teacher.waitForFunction(() => window.atlas.sliceState()?.parts.length > 5);
  await teacher.click('[data-add="findslice"]');
  await added(4);
  await teacher.click('[data-add="nameslice"]');
  await added(5);
  await shot(teacher, 'prof-composition');
  await teacher.click('#slices-close');

  await teacher.click('#exam-editor summary');
  await teacher.fill('#exam-free-text', 'Combien de vertèbres cervicales ?');
  const inputs = teacher.locator('#exam-free input[type="text"]');
  await inputs.nth(0).fill('Sept');
  await inputs.nth(1).fill('Douze');
  await teacher.locator('#exam-free input[type="radio"]').nth(0).check();
  await teacher.click('#exam-free button');
  await added(6);
  assert.match(await teacher.textContent('#exam-summary'), /6 questions, 6 points/);
});

test('une structure cachee est signalee avant d etre ajoutee', async () => {
  await choose(teacher, 'liver');
  await teacher.evaluate(() => { window.atlas.state.layers = [0, 0, 0, 0, 0, 0, 0, 0]; window.atlas.refresh(); });
  await teacher.click('[data-add="find3d"]');
  await teacher.waitForTimeout(500);
  assert.equal(await count(), 6);
  await teacher.evaluate(() => window.atlas.reset());
});

test('lancement : l eleve s identifie, ne voit aucun nom et repond a tout', async () => {
  await teacher.click('#exam-launch');
  await pupil.waitForSelector('#take-name');
  await shot(pupil, 'eleve-accueil');
  await pupil.fill('#take-name', 'Camille Martin');
  await pupil.click('#take-body button[type="submit"]');
  await pupil.waitForSelector('.take-prompt');
  for (const id of ['#top', '#info', '#dock', '#classe-student']) assert.equal(await pupil.locator(id).isVisible(), false, id);

  const exam = server.room.view('teacher').exam;
  assert.equal(exam.questions.length, 6);
  for (let step = 0; step < 6; step++) {
    await pupil.waitForFunction(n => document.querySelector('.take-kind')?.textContent.startsWith(`Question ${n} sur 6`), step + 1);
    const prompt = await pupil.textContent('.take-prompt');
    const kind = (await pupil.textContent('.take-kind')).split(' · ')[1];
    const names = { find3d: 'Localiser en 3D', name3d: 'Nommer en 3D', findslice: 'Localiser sur une coupe', nameslice: 'Nommer sur une coupe', qcm: 'Question libre' };
    let at = exam.questions.findIndex(q => q.prompt === prompt && names[q.type] === kind);
    // Deux questions « nommer en 3D » partagent leur enonce : le champ de saisie les departage.
    if (exam.questions[at].type === 'name3d') {
      const typedNow = await pupil.locator('#take-text').count() > 0;
      at = exam.questions.findIndex(o => o.type === 'name3d' && (o.mode === 'typed') === typedNow);
    }
    const q = exam.questions[at];
    await pupil.waitForTimeout(1200);
    // Le point a toucher se calcule camera arretee.
    await pupil.waitForFunction(() => !window.atlas.viewer.flight && !window.atlas.viewer.loading);
    await shot(pupil, `eleve-${q.type}-${q.mode || ''}`);
    if (q.type === 'find3d') {
      const point = await pupil.evaluate(els => {
        const box = document.getElementById('view').getBoundingClientRect();
        for (let y = box.top + 10; y < box.bottom - 10; y += 6) for (let x = 10; x < box.right - 10; x += 6) {
          if (els.includes(window.atlas.viewer.pick(x, y)?.index)) return [x, y];
        }
        return null;
      }, q.els);
      assert.ok(point, 'la structure est visible sur le telephone');
      await pupil.mouse.click(...point);
    } else if (q.type === 'findslice') {
      await pupil.waitForFunction(els => els.some(i => window.atlas.slicePoint(i)), q.els);
      const point = await pupil.evaluate(els => els.map(i => window.atlas.slicePoint(i)).find(Boolean), q.els);
      await pupil.mouse.click(...point);
    } else if (q.mode === 'typed') {
      // Sans accent ni majuscule : la correction doit l'accepter.
      await pupil.fill('#take-text', q.accept[0].normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase());
      await pupil.press('#take-text', 'Enter');
    } else if (q.type === 'qcm') {
      await pupil.click('.take-choices .answer:has-text("Douze")'); // erreur volontaire
    } else {
      await pupil.click(`.take-choices .answer[data-choice="${q.correct}"]`);
    }
    await pupil.waitForFunction(k => document.querySelectorAll('.take-dots button.done').length === k, step + 1);
    assert.equal(await pupil.locator('#tip').isVisible(), false);
    if (step < 5) await pupil.click('#take-body .row button:has-text("Suivante")');
  }
});

test('le professeur suit, clot, corrige et exporte ; l eleve voit sa note', async () => {
  await teacher.waitForFunction(() => document.getElementById('exam-table').textContent.includes('6/6'));
  await pupil.click('#take-submit');
  await pupil.click('#take-submit');
  await pupil.waitForFunction(() => document.getElementById('take-body').textContent.includes('Votre copie est rendue'));
  await teacher.waitForFunction(() => document.getElementById('exam-run-status').textContent.includes('1 rendue'));
  const student = server.room.view('teacher').exam.students[0];
  assert.deepEqual(student.marks.filter(m => !m).length, 1, JSON.stringify(student));
  await teacher.click('.exam-student');
  await shot(teacher, 'prof-notes');
  assert.match(await teacher.textContent('.exam-student b'), /16,7\/20/);
  await teacher.locator('.exam-copy button.wrong').click();
  await teacher.waitForFunction(() => document.querySelector('.exam-student b').textContent === '20/20');

  const [download] = await Promise.all([teacher.waitForEvent('download'), teacher.click('#exam-csv')]);
  const csv = await readFile(await download.path(), 'utf8');
  assert.match(csv, /Camille Martin;20;6;6;6;oui/);

  await teacher.click('#exam-release');
  await teacher.click('#exam-release');
  await pupil.waitForSelector('.take-note');
  assert.equal(await pupil.textContent('.take-note'), '20 / 20');
  await pupil.locator('.take-result button').first().click();
  await pupil.waitForTimeout(1200);
  await shot(pupil, 'eleve-correction');
  await teacher.click('#exam-stop');
  await teacher.click('#exam-stop');
  await pupil.waitForSelector('#exam-take', { state: 'hidden' });
  assert.equal(await pupil.locator('#classe-student').isVisible(), true);
  assert.equal(await pupil.locator('#top').isVisible(), true);
});

test('essai par le professeur, sans classe : meme parcours, note immediate', async () => {
  await teacher.click('#classe-exam-open');
  await teacher.click('#exam-try');
  await teacher.fill('#take-name', 'Essai');
  await teacher.click('#take-body button[type="submit"]');
  await teacher.waitForSelector('.take-prompt');
  await teacher.waitForTimeout(1500);
  await shot(teacher, 'essai-question');
  await teacher.click('#take-submit');
  await teacher.click('#take-submit');
  await teacher.waitForSelector('.take-note');
  assert.equal(await teacher.textContent('.take-note'), '0 / 20');
  await teacher.click('#take-quit');
  await teacher.waitForSelector('#exam-editor', { state: 'visible' });
});

test('examen sur le corps feminin : l eleve change de corps tout seul, et retrouve sa copie apres rechargement', async () => {
  server.room.teach({ exam: { start: { title: 'Femme', female: true, questions: [{ type: 'qcm', prompt: 'Combien ?', choices: ['Un', 'Deux'], correct: 0 }] } } });
  await pupil.waitForFunction(() => document.body.classList.contains('female') && document.getElementById('take-name'));
  await pupil.fill('#take-name', 'Camille Martin');
  await pupil.waitForFunction(() => !document.querySelector('#take-body button[type="submit"]').disabled);
  await pupil.click('#take-body button[type="submit"]');
  await pupil.waitForSelector('.take-prompt');
  await pupil.reload();
  await pupil.waitForSelector('.take-prompt');
  assert.equal(await pupil.textContent('.take-prompt'), 'Combien ?');
  assert.equal(server.room.view('teacher').exam.students.length, 1);
  server.room.teach({ exam: { stop: true } });
});

test('aucune erreur dans la console', () => assert.deepEqual(errors, []));
