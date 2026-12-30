// Point d'entree : charge les donnees, cree la vue 3D puis branche les fonctionnalites.
import * as THREE from 'three';
import { BODY_FILES, bindSex, female } from './body/sex.js';
import { app, state, LAYERS, PRESETS, original } from './core/app.js';
import { $ } from './core/dom.js';
import { toast } from './core/toast.js';
import { readJson, readBinary, embedded, VERSION, desktop } from './data/loader.js';
import { Viewer } from './engine/viewer.js';
import { buildConcepts, conceptOfPart, concepts } from './body/concepts.js';
import { refresh } from './body/visibility.js';
import { bindSystems, preset } from './body/systems.js';
import { names } from './core/text.js';
import { active, applyLevel, child, level, school } from './core/level.js';
import { bindKid, enter, greet } from './features/ages/enfant.js';
import { gameState, startGame } from './features/ages/jeux.js';
import { bindTeen, labState, openInquiry, openLab, openBench, openSchema } from './features/ages/college.js';
import { bindLevel } from './features/level.js';
import { bindGallery, hasFilm, openGallery, playFilm } from './features/galerie.js';
import { bindOpening, endOpening, frame as openingFrame, playOpening, setOpening, wantsOpening } from './features/ouverture.js';
import { waveHello } from './features/ages/fete.js';
import { bindBody } from './features/physiology/walker.js';
import { bindVitrine, showing, startVitrine, stopVitrine } from './features/vitrine.js';
import { bindBackup } from './features/backup.js';
import { bindSheet, showSheet, choose, isolate, reset } from './body/selection.js';
import { bindSearch } from './body/search.js';
import { bindTours, startTour } from './body/tours.js';
import { bindExercises, startQuiz } from './body/exercise.js';
import { bindModes, setMode, leaveModes } from './body/modes.js';
import { bindOverlay, scheduleLabels, beforeMeasure } from './body/overlay.js';
import { bindInput } from './body/input.js';
import { createStudio } from './organs/studio.js';
import { createPrefs } from './features/prefs.js';
import { createAccount } from './features/account.js';
import { quiz } from './features/quiz.js';
import { readView } from './features/share.js';
import { saveImage, capture } from './features/capture.js';
import { restoreView, shareCurrentView } from './features/view-link.js';
import { bindReport } from './features/report.js';
import { welcome, setupInstall } from './features/startup.js';
import { applyRender, bindRenderMode, bindCompass, viewers } from './features/render-mode.js';
import { addBaseCommands } from './features/commands.js';
import { bindPalette } from './features/palette.js';
import { bindDissection } from './features/dissection.js';
import { bindAnnotate } from './features/annotate.js';
import { bindLessons, receiveLink } from './features/lessons.js';
import { bindNotes } from './features/notes.js';
import { bindReview } from './features/review/panel.js';
import { bindClasse } from './features/classe/panel.js';
import { bindMinute, runMinute } from './features/performance/minute.js';
import { bindPerformance } from './features/performance/panel.js';
import { bindXR, startXR, xrSession } from './features/xr/session.js';
import { bindRevision } from './features/revision.js';
import { bindSpeech } from './features/speech.js';
import { bindRelations, showNerve } from './features/relations.js';
import { bindAsk, ask } from './features/ask/panel.js';
import { bindLearn } from './features/learn/panel.js';
import { bindTutorial, startTutorial } from './features/tutorial/player.js';
import { bindSlices, slicePoint, sliceState } from './features/slices/panel.js';
import { bindProbe } from './features/probe/panel.js';
import { bindLens } from './features/lens.js';
import { bindPlate, openPlate } from './features/plate/panel.js';
import { bindNative } from './features/native.js';
import { bindPrint } from './features/print.js';
import { bindEditor } from './features/exam/editor.js';
import { bindLinks } from './features/links.js';
import { bindHome } from './body/home.js';
import { bindCompare, compareState, startCompare } from './features/compare/panel.js';
import { bindPhysiology, physiologyButton, sceneNow, startPhysiology } from './features/physiology/player.js';

function createViewer(meta) {
  try {
    const viewer = new Viewer($('view'), meta);
    viewer.loading = true;
    viewer.margin = 1.36; // place pour l'en-tete et la barre d'outils
    return viewer;
  } catch (error) {
    $('load-text').textContent = 'Ce navigateur ne peut pas afficher la 3D (WebGL 2 indisponible).';
    throw error;
  }
}

function setupPrefs() {
  app.prefs = createPrefs({
    onChange(prefs, changed) {
      for (const v of viewers()) applyLook(v, prefs, changed);
      names.en = prefs.names === 'en';
      if (changed === 'names') renamed();
      if (changed === 'text') { scheduleLabels(); app.studio?.scheduleLabels(); }
    },
  });
  app.prefs.apply();
}
// Changement de langue des noms : ce qui est affiche est reecrit sur place.
function renamed() {
  document.documentElement.dataset.names = names.en ? 'en' : 'fr';
  if (state.concept) showSheet(state.concept);
  scheduleLabels();
  app.studio?.renamed();
}
function applyLook(viewer, prefs, changed) {
  if (!changed || changed === 'stage') viewer.setStage(prefs.stage);
  if (!changed || changed === 'quality') viewer.setQuality(prefs.quality);
  if (!changed || changed === 'light') viewer.setLight(prefs.light);
  if (!changed || changed === 'lens') viewer.setLens(prefs.lens);
  if (!changed || changed === 'still') viewer.setStill(prefs.still === 'photo');
  if (!changed || changed === 'render') applyRender(prefs.render, [viewer]);
}

function bindUi() {
  bindSystems();
  bindSheet();
  bindSearch();
  bindTours();
  bindExercises();
  bindModes();
  beforeMeasure(leaveModes);
  bindOverlay();
  bindInput();
  bindReport();
  bindRenderMode();
  bindCompass(app.viewer, 'compass');
  addBaseCommands();
  bindPalette();
  bindDissection();
  bindAnnotate();
  bindLessons();
  bindNotes();
  bindRevision();
  bindSpeech();
  bindSlices();
  bindProbe();
  bindPrint();
  bindLens();
  bindPlate();
  bindNative();
  bindEditor();
  bindPhysiology();
  bindHome();
  bindLinks();
  bindCompare();
  bindRelations();
  bindAsk();
  bindLearn();
  bindTutorial();
  bindPerformance();
  bindMinute();
  bindBackup();
  bindLevel();
  bindVitrine();
  bindOpening();
  bindGallery();
  if (child) bindKid(concepts);
  else if (active) bindTeen(concepts);
  $('btn-capture').onclick = capture;
  $('btn-help').onclick = () => $('help').showModal();
  $('btn-share').onclick = shareCurrentView;
  // Dans un artefact, le bouton Image n'apparait que si la page a le droit d'enregistrer des fichiers.
  if (window.claude) {
    Promise.resolve().then(() => window.claude.use('downloads')).then(
      downloads => { $('btn-capture').hidden = !downloads; },
      () => { $('btn-capture').hidden = true; });
  }
}

// Le squelette d'abord, pour voir quelque chose au plus vite ; la suite arrive pendant qu'on explore.
async function streamBody() {
  const { meta, viewer } = app;
  const order = [2, 6, 3, 4, 5, 7, 1, 0, 8, 9].filter(l => meta.files[l]);
  const total = order.reduce((n, l) => n + meta.files[l].bytes, 0);
  const front = new THREE.Vector3(0.16, 0.04, 1);
  let done = 0, moved = false, first = true;
  viewer.canvas.addEventListener('pointerdown', () => { moved = true; }, { once: true });
  viewer.canvas.addEventListener('wheel', () => { moved = true; }, { once: true, passive: true });
  for (const layer of order) {
    const text = `Chargement : ${LAYERS[layer].name.toLowerCase()} · ${Math.round(done / total * 100)} %`;
    $(first ? 'load-text' : 'streaming').textContent = text;
    await viewer.addLayer(layer, await readBinary(BODY_FILES.layer(layer)));
    done += meta.files[layer].bytes;
    $('load-bar').style.width = `${done / total * 100}%`;
    refresh();
    if (first) {
      first = false;
      if (child) document.body.classList.add('ready');
      viewer.flyTo(viewer.visibleBox(), front, true);
      viewer.materialize();
      $('loading').classList.add('done');
      $('streaming').hidden = false;
    }
  }
  $('streaming').hidden = true;
  viewer.loading = false;
  if (child) greet(); else if (!moved) viewer.flyTo(viewer.visibleBox(), front);
}

// Maillages alleges : un confort, charge apres tout le reste. La page autonome ne les a pas et s'en passe.
async function streamLight() {
  if (embedded('atlas')) return;
  try {
    for (const layer of Object.keys(app.meta.files)) await app.viewer.addLevels(Number(layer), await readBinary(BODY_FILES.light(layer)));
    app.viewer.lightened = true;
  } catch (error) { console.info('Maillages allégés absents :', error.message); }
}

// Les liens entre os et muscles se calculent pendant les temps morts : la premiere marche part alors sans attendre.
function prepareMoves() {
  if (app.viewer.software || female) return;
  (window.requestIdleCallback || (f => setTimeout(f, 1500)))(() => bindBody(app.viewer, original(app.meta.parts)).catch(() => {}));
}

async function loadStudio() {
  app.catalog = await readJson('organs');
  // Les regions montrent des pieces que le primaire et le college ne chargent pas.
  if (school) app.catalog.organs = app.catalog.organs.filter(o => !o.region);
  app.account = await createAccount({ toast, onPlan: () => app.studio?.renderList() });
  app.studio = createStudio({
    catalog: app.catalog, cards: app.meta.cards, toast, save: saveImage, quiz,
    locked: id => app.account.locked(id),
    onLocked: () => app.account.offers(),
    onViewer: viewer => { applyLook(viewer, app.prefs.get()); bindCompass(viewer, 's-compass'); },
    extras: physiologyButton,
    loadOrgan: id => {
      const organ = app.catalog.organs.find(o => o.id === id);
      const url = organ.premium ? `api/organ?id=${id}&v=${VERSION.slice(3)}` : `data/organ_${id}.bin${VERSION}`;
      return readBinary(`organ_${id}`, url);
    },
  });
}

async function main() {
  document.documentElement.dataset.level = level;
  app.meta = await readJson(BODY_FILES.atlas);
  applyLevel(app.meta);
  buildConcepts(app.meta);
  app.viewer = createViewer(app.meta);
  setupPrefs();
  app.viewer.start();
  bindUi();
  bindSex();
  document.body.classList.toggle('desktop', desktop);
  setupInstall();
  await streamBody();
  await loadStudio();
  bindReview(); // apres l'atelier : il suit l'organe ouvert
  bindXR();
  streamLight().then(prepareMoves);

  // Acces pour les essais automatises.
  window.atlas = {
    state, viewer: app.viewer, concepts, choose, startTour, startQuiz, preset, PRESETS, refresh, isolate, reset, sliceState, slicePoint,
    studio: app.studio, setMode, quiz, account: app.account, prefs: app.prefs, startPhysiology, showNerve, ask, level, conceptOfPart, startTutorial, startCompare, compareState, runMinute, sceneNow, openPlate, meta: app.meta, startXR, xrSession,
    enter, startGame, gameState, openInquiry, openLab, openSchema, openBench, labState, startVitrine, stopVitrine, showing, waveHello, openGallery, playFilm, setOpening, openingFrame, endOpening, playOpening,
  };

  const inClass = bindClasse(); // seulement avec une adresse de classe
  const open = view => (view.m === 's' ? receiveLink(view.d) : restoreView(view));
  const view = readView(location.hash);
  if (!view && !inClass && !location.hash && !child) { const choice = wantsOpening(); if (choice) await (choice === 'film' && hasFilm() ? playFilm() : playOpening()); }
  if (location.hash === '#vitrine' && !child) startVitrine();
  else if (view) await open(view);
  else if (!inClass && !location.hash && !child) welcome();
  window.addEventListener('hashchange', () => { const next = readView(location.hash); if (next) open(next); });
}

main().catch(error => {
  console.error(error);
  $('load-text').textContent = 'Le chargement a échoué. Rechargez la page.';
});
