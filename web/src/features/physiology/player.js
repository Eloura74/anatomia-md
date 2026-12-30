// Lecteur des animations de physiologie : enchaine les phases et applique les effets aux pieces.
import * as THREE from 'three';
import { app, state, original } from '../../core/app.js';
import { female } from '../../body/sex.js';
import { $, el } from '../../core/dom.js';
import { read, write } from '../../core/store.js';
import { toast } from '../../core/toast.js';
import { refresh } from '../../body/visibility.js';
import { conceptOfPart, muscleFor } from '../../body/concepts.js';
import { label } from '../../core/text.js';
import { setMode, leaveModes, onLeave, closePopovers, popover, inStudio, syncClip } from '../../body/modes.js';
import { showSheet, sheetExtensions } from '../../body/selection.js';
import { narrate, hush, soundOn, setSound, canSpeak, onVoices } from '../speech.js';
import { createMotion, muscleOf, jointsOf, JOINTS } from './motion.js';
import { GAITS, STEP, activity } from './gait-rules.js';
import { drawFrieze } from './frise.js';
import { child } from '../../core/level.js';
import { createWalker, SEGMENT } from './walker.js';
import { createTrack } from '../../engine/track.js';
import { createBall, createRibbon, createStairs } from './stagecraft.js';
import { Flow } from '../../engine/flow.js';
import { clearEffects, rest, setEffect, wave } from '../../engine/effects.js';
import { addCommands } from '../commands.js';
import { SCENARIOS, SUPPLY } from './scenarios.js';
import { drawTrace } from './trace.js';
import { createProps } from './props.js';
import { CASES, createScene } from './cases.js';
import { JOURNEYS } from './journeys.js';
import { canRecord, record, recording, stopRecording } from './video.js';
import { clearNotes, drawMap, drawNotes } from './guide.js';
import { bindUnderstanding, openTab, setupUnderstanding } from './understand.js';
import { conceptOfPart as conceptAt } from '../../body/concepts.js';

const SECONDS = 5, CASE_SECONDS = 9; // duree de lecture d'une phase, sans rapport avec la duree reelle
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
let run = null, calls = 0;

// Le corps feminin n'a ni dents, ni diaphragme, ni uretre : les phases et animations qui en dependent n'y sont pas proposees.
const FEMALE = new Set(['voyage', 'vivant', 'circulation', 'pouls', 'digestion', 'urine', 'cerveau', 'ovocyte', 'irrigation', 'infarctus', 'avc', 'fracture', 'calcul', 'pneumothorax', 'asthme', 'embolie', 'ligament', 'arthrose', 'valve', 'v-sang', 'v-aliments', 'v-urine', 'v-vue', 'v-geste', 'v-profondeur']);
const ABSENT = female ? { digestion: 'bouche', urine: 'miction' } : { irrigation: 'uterus' };
const scenarios = () => app.meta.physiology
  .filter(s => SCENARIOS[s.id] && (female ? SCENARIOS[s.id].organ || FEMALE.has(s.id) : s.id !== 'ovocyte'))
  .map(s => (ABSENT[s.id] ? { ...s, phases: s.phases.filter(p => p.id !== ABSENT[s.id]) } : s));
// Rendu « Lumiere » pendant les animations du corps entier, au choix.
const LIGHT = 'anatomia.lumiere', lightOn = () => read(LIGHT, 1) === 1;
function dress() {
  const { scenario, viewer } = run, light = !scenario.organ && !scenario.motion && !scenario.look;
  $('physio-light').hidden = !light;
  $('physio-light').setAttribute('aria-pressed', String(lightOn()));
  $('physio-light').disabled = !!run.cut;
  // Une coupe se lit mal dans des volumes de verre : elle passe en matiere pleine.
  viewer.setStyle(run.cut || scenario.look ? 'classic' : light && lightOn() ? 'lumiere' : app.prefs.get().render);
}
const info = id => scenarios().find(s => s.id === id);
let watcher = null;
// Prevenu a chaque phase affichee (et a la fermeture).
export const onPhase = fn => { watcher = fn; };
const endings = [];
export const onPhysiologyEnd = fn => endings.push(fn);
// La phase affichee, sous la forme "coeur/2" (vide quand l'animation est fermee).
export const sceneNow = () => run?.scene && { scene: run.scene, T: run.phase + progressNow(), playing: run.playing, exploring: !!run.exploring };
export const currentTitle = () => run && { title: run.text.title, phase: run.text.phases[run.phase].title };
// Reprend du debut et joue jusqu'au bout ; repond quand la derniere image est atteinte, ou faux si l'animation est quittee.
export function playThrough() {
  const mine = run;
  if (!mine?.scene) return Promise.resolve(false);
  openTab('animation');
  Object.assign(mine, { ended: false, playing: true, healthy: false, last: performance.now() });
  showPhase(0);
  return new Promise(done => { const watch = setInterval(() => { if (run !== mine || mine.ended || (!mine.playing && !mine.ended)) { clearInterval(watch); done(run === mine && !!mine.ended); } }, 100); });
}
export const physiologyState = () => (run ? `${run.text.id}/${run.phase}` : '');
const smooth = x => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

// Effet vise pour une piece pendant une phase : les regles qui la concernent, dans l'ordre.
function target(part, item, rules) {
  const out = { ...rest(), pulse: 0, solid: false };
  for (const [test, props] of rules) {
    if (!test(part)) continue;
    const { scale, shift, ...others } = props;
    Object.assign(out, others);
    if (scale) out.scale = new THREE.Vector3(...scale);
    if (shift) out.shift = new THREE.Vector3(...(typeof shift === 'function' ? shift(item.center) : shift));
  }
  return out;
}

function prepare(scenario, text, viewer, parts) {
  const targets = text.phases.map(phase => viewer.parts.map((item, i) =>
    item && target(parts[i], item, [...scenario.base, ...(scenario.phases[phase.id] || [])])));
  if (scenario.wave) {
    const box = new THREE.Box3();
    viewer.parts.forEach((item, i) => { if (item && scenario.wave.around(parts[i])) box.union(item.box); });
    box.getCenter(wave.uFlowOrigin.value);
    // L'onde de la digestion part du haut : la bouche.
    wave.uFlowFreq.value = scenario.wave.frequency;
  }
  return targets;
}

// Muscles d'un mouvement, avec leur action d'apres la fiche musculaire.
function listMuscles(joint, viewer, parts) {
  const found = new Map();
  if (joint) viewer.parts.forEach((item, i) => {
    const role = item && muscleOf(joint, parts[i])?.role;
    if (!role || role === 'none') return;
    const concept = conceptOfPart(i);
    found.set(concept.en, { concept, role });
  });
  $('physio-muscles').hidden = !found.size;
  $('physio-muscles').querySelector('summary').textContent = `Muscles en jeu (${found.size})`;
  $('physio-muscles').querySelector('ul').replaceChildren(...[...found.values()].map(({ concept }) => {
    const item = el('li'), muscle = muscleFor(concept);
    const button = el('button', label(concept), { className: 'link', title: 'Montrer seulement ce muscle' });
    button.setAttribute('aria-pressed', 'false');
    button.onclick = () => {
      const same = run.only === concept;
      run.only = same ? null : concept;
      for (const b of item.parentNode.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b === button && !same));
      showScene();
    };
    item.append(button, muscle?.action ? ` : ${muscle.action}` : '');
    return item;
  }));
}

export async function startPhysiology(id, at = 0) {
  const scenario = SCENARIOS[id], text = info(id);
  if (!scenario || !text) return;
  if (scenario.organ) {
    if (!app.studio) return toast('Les organes détaillés se chargent encore.');
    if (app.account?.locked(scenario.organ)) return app.account.offers();
    stopPhysiology();
    await setMode('studio', scenario.organ);
    if (app.studio.organ?.id !== scenario.organ) return toast('Cette animation ne peut pas être affichée.');
    $('s-reset')?.click();
  } else {
    if (app.viewer.loading) return toast('Le corps finit de se charger.');
    await setMode('body');
    leaveModes();
    showSheet(null);
    state.selection = new Set();
    state.explode = 0;
    $('explode').value = 0;
    state.clip.axis = 0;
    syncClip();
  }
  closePopovers();
  $('physio-resume').hidden = true;
  const viewer = scenario.organ ? app.studio.viewer : app.viewer;
  const parts = scenario.organ ? app.studio.organ.parts : scenario.extra ? app.meta.parts : original(app.meta.parts);
  // Une piece deformee par un cas doit d'abord avoir retrouve sa forme.
  if (run) stopPhysiology();
  const call = ++calls;
  let walker = null;
  if (scenario.gait) {
    if (!viewer.bound) { toast('Préparation du mouvement…'); await new Promise(done => setTimeout(done, 30)); }
    walker = await createWalker(viewer, parts);
    if (call !== calls || inStudio()) return walker.release();
  }
  run = {
    walker, track: walker && createTrack(viewer, walker.ground), cycle: 0, stage: walker && GAITS[scenario.gait],
    flying: walker && GAITS[scenario.gait].flights.map(f => f.map(t => walker.rest(GAITS[scenario.gait].pose(t)))),
    scenario, text, viewer, parts, phase: 0, elapsed: 0, clock: 0, speaking: false, playing: !calm.matches, speed: 1, last: performance.now(),
    targets: prepare(scenario, text, viewer, parts),
    props: scenario.props ? createProps(scenario.props, viewer, parts) : null,
    scene: CASES[id] || JOURNEYS[id] ? createScene(CASES[id] || JOURNEYS[id], viewer, parts) : null,
    motion: scenario.motion ? createMotion(viewer, parts, scenario.motion) : null,
    breathing: scenario.breathing && viewer.parts.map((item, i) => item && target(parts[i], item, [...scenario.base, ...scenario.breathing])),
  };
  listMuscles(scenario.motion, viewer, parts);
  setupCase();
  $('physio-scrub-box').hidden = !run.motion && !run.walker;
  $('physio-scrub-box').firstChild.data = run.walker ? (scenario.gait === 'saut' ? 'Moment du saut' : 'Moment du pas') : 'Position de l’articulation';
  $('physio-focus').hidden = !run.motion;
  $('physio-frieze-box').hidden = !run.walker;
  $('physio-focus').setAttribute('aria-pressed', 'false');
  for (const name of ['physio-prev', 'physio-next']) $(name).hidden = text.phases.length < 2;
  if (!viewer.physiologyHook) { viewer.physiologyHook = true;
    viewer.onFrame.push(now => frame(viewer, now));
    viewer.cruise = now => drift(viewer, now);
    for (const event of ['pointerdown', 'wheel']) viewer.canvas.addEventListener(event, () => { if (run) run.held = true; }, { passive: true });
  }
  document.body.classList.add('physiology');
  $('physio').hidden = false;
  $('physio-trace-box').hidden = !scenario.trace;
  $('physio-legend').hidden = !scenario.legend;
  $('physio-legend').replaceChildren(...(scenario.legend || []).map(([color, label]) => {
    const dot = el('i'), item = el('span');
    dot.style.background = color;
    item.append(dot, label);
    return item;
  }));
  $('physio-explore').hidden = !run.scene || !!scenario.organ;
  $('physio-source').textContent = `${text.source} · non relu${scenario.clinical ? ' · ne sert ni au diagnostic ni au traitement' : ''}`;
  dress();
  if (walker) dressStage(); // apres le choix du rendu : les accessoires s'y accordent
  showPhase(at);
  window.dispatchEvent(new Event('resize'));
  if (run.walker) { spring.eye.set(0, 0, 0); spring.aim.set(0, 0, 0); }
  if (run.scene) openCamera();
  else if (!scenario.shots) aim(); // un film a deja lance le mouvement de son premier plan
}

// Le plan d'un film, ou les reglages de l'animation.
const shot = () => run.scenario.shots?.[run.text.phases[run.phase].id] || run.scenario;

// Cadre les pieces de l'animation, visibles ou non (un plan peut viser une region dont il cache une partie).
function aim(length) {
  const { scenario, viewer, parts } = run, { frame, view } = shot();
  const frameBox = !frame ? viewer.visibleBox() : scenario.shots
    ? viewer.parts.reduce((box, item, i) => (item && frame(parts[i]) ? box.union(item.box) : box), new THREE.Box3())
    : viewer.visibleBox(i => frame(parts[i]));
  // Place pour le mouvement : le cadre est pris sur la position de depart.
  if (scenario.space && !frameBox.isEmpty()) { frameBox.min.add(new THREE.Vector3(...scenario.space[0])); frameBox.max.add(new THREE.Vector3(...scenario.space[1])); }
  // Gros plan : on ne garde que le milieu du cadre.
  const { close = 1 } = shot();
  if (close < 1) { const middle = frameBox.getCenter(new THREE.Vector3()), size = frameBox.getSize(new THREE.Vector3()); frameBox.setFromCenterAndSize(middle, size.setY(size.y * close)); }
  if (!frameBox.isEmpty()) viewer.flyTo(frameBox.expandByScalar(scenario.organ ? 0 : 0.04), new THREE.Vector3(...(view || [0.12, 0.05, 1])), false, length);
}

export function stopPhysiology() {
  if (!run) return;
  if (recording()) stopRecording(true);
  splitView(false);
  const { viewer, scenario, motion, props, scene, text, walker, track, set } = run;
  run = null; calls++;
  hush();
  motion?.restore();
  walker?.release(); track?.dispose(); for (const piece of set || []) piece.dispose();
  props?.dispose();
  scene?.dispose();
  if (viewer.flow) viewer.flow.gate = viewer.flow.warp = null;
  if (scene) viewer.shift();
  viewer.flow?.clear();
  wave.uLive.value = 0;
  clearEffects(viewer);
  viewer.setStyle(app.prefs.get().render);
  document.body.classList.remove('physiology');
  $('physio').hidden = true;
  watcher?.(null);
  clearNotes();
  $('scene-map').hidden = true;
  document.body.classList.remove('exploring');
  delete document.body.dataset.scene;
  window.dispatchEvent(new Event('resize'));
  if (!scenario.organ) { state.scene = null; refresh(); }
  for (const fn of endings) fn(text.id);
}

function showPhase(n, at = 0) {
  const count = run.text.phases.length;
  run.phase = ((n % count) + count) % count;
  run.elapsed = at * pace();
  const phase = run.text.phases[run.phase];
  $('physio-title').textContent = `${run.text.title} · ${run.phase + 1} sur ${count}`;
  $('physio-phase').textContent = phase.title;
  $('physio-text').textContent = phase.text;
  $('physio-play').textContent = run.playing ? 'Pause' : 'Lecture';
  speak();
  [...$('physio-ticks').children].forEach((tick, i) => (i === run.phase ? tick.setAttribute('aria-current', 'step') : tick.removeAttribute('aria-current')));
  [...$('physio-steps').children].length === count || $('physio-steps').replaceChildren(...run.text.phases.map(() => el('i')));
  [...$('physio-steps').children].forEach((dot, i) => dot.classList.toggle('on', i <= run.phase));
  showScene();
  listVessels(phase.id);
  // Un cas garde les memes particules du debut a la fin : c'est leur debit qui change.
  if (!run.scene || !run.streaming) startFlow();
  if (run.scene) {
    run.streaming = true;
    if (run.viewer.flow && run.scene.gate) { run.viewer.flow.gate = (item, v) => run.scene.gate(item, v); run.viewer.flow.warp = run.scene.warp || null; }
    cutCase(); clearPanel();
  }
  // A l'arret, l'etape choisie montre son moment du cycle.
  if (run.walker && !run.playing) run.cycle = run.stage.phases[phase.id];
  apply(run.scene ? at : run.playing ? 0 : 1);
  if (run.scene) run.held = false;
  else if (run.scenario.shots) { run.held = false; aim(1900); }
  watcher?.({ scenario: run.text.id, id: phase.id, text: phase.text });
}

// Vaisseaux allumes dans cette phase, tels que le modele les nomme.
function listVessels(phase) {
  const test = run.scenario.vessels?.(phase), names = test ? [...new Set(run.parts.filter((part, i) => run.viewer.parts[i] && test(part)).map(part => part.fr || part.en))] : [];
  $('physio-vessels').hidden = !names.length;
  $('physio-vessels').textContent = names.length ? `Dans ce modèle : ${names.slice(0, 7).join(', ')}${names.length > 7 ? ` et ${names.length - 7} autres` : ''}.` : '';
}

// Point de depart d'un flux : un repere du modele, ou l'origine de l'onde.
function flowStart(from, { box }) {
  const middle = box.getCenter(new THREE.Vector3());
  if (Array.isArray(from)) return new THREE.Vector3(...from);
  if (from === 'top') middle.y = box.max.y;
  else if (from === 'bottom') middle.y = box.min.y;
  else if (from === 'front') middle.z = box.max.z;
  else if (from === 'outer') middle.x = Math.abs(box.min.x) > Math.abs(box.max.x) ? box.min.x : box.max.x;
  else if (from === 'inner') middle.x = Math.abs(box.min.x) < Math.abs(box.max.x) ? box.min.x : box.max.x;
  else return wave.uFlowOrigin.value;
  return middle;
}
function startFlow() {
  const { viewer, targets, phase } = run;
  const streams = viewer.parts.flatMap((item, i) => {
    const effect = item && targets[phase][i];
    return effect?.flow ? [{ item, direction: Math.sign(effect.flow), color: effect.glow[3] ? effect.glow.slice(0, 3) : [1, 0.25, 0.2], from: flowStart(effect.from, item) }] : [];
  });
  if (!viewer.flow && !streams.length) return;
  viewer.flow ||= new Flow(viewer);
  viewer.flow.set(streams);
  run.streams = streams;
}

// ---- Cas cliniques : temps continu, frise, camera qui suit l'action.
const pace = () => (run.scene ? CASE_SECONDS : SECONDS), progressNow = () => Math.min(1, run.elapsed / pace());
function setupCase() {
  const { scene, text } = run;
  setupUnderstanding(scene && text, T => { run.playing = false; seek(T, true); });
  $('physio-time-box').hidden = !scene;
  $('physio-healthy').hidden = $('physio-split').hidden = !run.scenario.clinical;
  $('physio-video').hidden = !scene || !canRecord();
  splitView(false);
  $('physio-cut').hidden = !scene?.cut;
  $('physio-steps').hidden = !!scene;
  $('physio-healthy').textContent = 'Voir sain';
  for (const id of ['physio-healthy', 'physio-cut']) $(id).setAttribute('aria-pressed', 'false');
  if (!scene) return;
  $('physio-time').max = text.phases.length * 1000;
  $('physio-time').value = 0;
  $('physio-ticks').replaceChildren(...text.phases.map((phase, i) => el('button', String(i + 1), { title: phase.title, onclick: () => { run.playing = false; seek(i + 0.8); } })));
}
// Se place a l'instant T (0 a nombre d'etapes). quiet : pas de voix pendant qu'on glisse.
function seek(T, quiet) {
  const last = run.text.phases.length, n = Math.min(last - 1, Math.floor(T)), at = Math.min(1, T - n);
  run.ended = false;
  if (n !== run.phase || !quiet) showPhase(n, at);
  else { run.elapsed = at * pace(); apply(at); }
  if (quiet) { hush(); run.speaking = false; }
  $('physio-play').textContent = 'Lecture';
  run.held = false;
  run.viewer.invalidate();
}
function cutCase() {
  if (!run.scene) return;
  run.scene.section(run.cut);
  if (run.cut && run.scene.cut) run.viewer.plane.setFromNormalAndCoplanarPoint(run.scene.cut.normal, run.scene.cut.point);
  else run.viewer.plane.set(new THREE.Vector3(0, -1, 0), 100);
}
// ---- Ecran partage : la meme scene dessinee deux fois par image, saine a gauche, a l'instant choisi a droite. Une seule camera.
function splitView(on) {
  if (!run || !!run.split === on) return;
  const { viewer } = run, host = $('split-view');
  run.split = on;
  $('physio-split').setAttribute('aria-pressed', String(on));
  host.hidden = $('split-names').hidden = !on;
  document.body.classList.toggle('splitting', on);
  if (!on) {
    viewer.twin = null;
    if (run.sane) { run.sane.points.removeFromParent(); run.sane.points.geometry.dispose(); run.sane = null; }
    if (viewer.flow) viewer.flow.points.visible = viewer.flow.particles.length > 0;
    clearPanel(); apply(progressNow());
    return;
  }
  run.healthy = false; $('physio-healthy').textContent = 'Voir sain'; $('physio-healthy').setAttribute('aria-pressed', 'false');
  // Le sang de la moitie saine a son propre cours : il ne s'arrete pas quand l'artere malade se bouche.
  if (viewer.flow?.particles.length) { run.sane = new Flow(viewer); run.sane.set(run.streams); run.sane.gate = (item, v) => run.scene.gate?.(item, v) ?? 1; run.sane.warp = run.scene.warp || null; }
  const g = host.getContext('2d');
  viewer.twin = () => {
    const { canvas } = viewer, box = canvas.getBoundingClientRect(), free = box.width * (1 - (run.room || 0)), half = Math.round(free / 2 / box.width * canvas.width), show = side => { if (viewer.flow) viewer.flow.points.visible = side && viewer.flow.particles.length > 0; if (run.sane) run.sane.points.visible = !side; };
    if (host.width !== half || host.height !== canvas.height) { host.width = half; host.height = canvas.height; Object.assign(host.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${free / 2}px`, height: `${box.height}px` }); $('split-names').style.width = `${free}px`; }
    const inset = viewer.inset, quarter = (free / 4) / box.width; // centre de chaque moitie, en part de la largeur
    run.healthy = true; apply(progressNow()); show(false);
    viewer.inset = { x: 1 - 2 * quarter, y: 0 }; viewer.offset(); viewer.render(false);
    g.clearRect(0, 0, half, host.height); g.drawImage(canvas, 0, 0, half, canvas.height, 0, 0, half, canvas.height);
    run.healthy = false; apply(progressNow()); show(true);
    viewer.inset = inset; viewer.offset(); viewer.render(false);
    viewer.dirty = false;
  };
  clearPanel(); apply(progressNow());
}

// Pose de camera voulue a cet instant : entre deux plans, elle glisse de l'un a l'autre.
function wanted(viewer) {
  const { scene } = run, T = run.healthy ? 0.5 : run.phase + progressNow();
  if (scene.pose) { const { target, dir, radius } = scene.pose(T); return { target, dir, far: viewer.reach(new THREE.Vector3(radius, radius, radius).multiplyScalar(2), dir, 0.06) }; }
  const keys = run.cut ? [[0, 'cut']] : scene.camera;
  const pose = name => {
    const { box, at, radius, view } = scene.poses[name], dir = new THREE.Vector3(...view).normalize();
    const size = box ? box.getSize(new THREE.Vector3()) : new THREE.Vector3(radius, radius, radius).multiplyScalar(2);
    return { target: box ? box.getCenter(new THREE.Vector3()) : at.clone(), dir, far: viewer.reach(size, dir, box ? undefined : 0.06) };
  };
  let i = keys.findIndex(([t]) => t > T);
  if (i < 0) i = keys.length;
  const a = pose(keys[Math.max(0, i - 1)][1]);
  if (i === 0 || i === keys.length) return a;
  const b = pose(keys[i][1]), t = smooth((T - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));
  return { target: a.target.lerp(b.target, t), dir: a.dir.lerp(b.dir, t).normalize(), far: a.far * (b.far / a.far) ** t };
}
// Le sujet se place dans la partie libre de l'ecran, a cote du panneau (ou au-dessus sur un telephone).
export function clearPanel() {
  if (document.body.classList.contains('vitrine')) return; // la vitrine place elle-meme le sujet
  const lecturing = document.body.classList.contains('lecturing'), box = $(lecturing ? 'lecture' : 'physio').getBoundingClientRect(), { innerWidth: w, innerHeight: h } = window;
  run.room = box.width && box.width < w * 0.6 ? (w - box.left) / w : 0;
  // Moitie malade : son centre est aux trois quarts de la largeur libre.
  if (run.split) run.viewer.shift(1 - 2 * 0.75 * (1 - run.room), 0);
  else if (lecturing) run.viewer.shift(0, Math.min(0.45, (h - box.top) / h));
  else if (!box.width) run.viewer.shift(0, 0);
  else run.viewer.shift(box.width < w * 0.6 ? (w - box.left) / w : 0, box.width < w * 0.6 ? 0 : (h - box.top) / h);
}
// La camera rejoint la pose voulue comme au bout d'un ressort amorti : sa vitesse varie sans jamais sauter, meme quand la frise saute.
const spring = { eye: new THREE.Vector3(), aim: new THREE.Vector3() }, delta = new THREE.Vector3(), pull = new THREE.Vector3();
function damp(value, goal, speed, dt, stiff = 4) {
  // Solution exacte de l'amortissement critique : stable quelle que soit la duree de l'image.
  delta.copy(value).sub(goal);
  pull.copy(speed).addScaledVector(delta, stiff).multiplyScalar(dt);
  const fade = Math.exp(-stiff * dt);
  speed.addScaledVector(pull, -stiff).multiplyScalar(fade);
  value.copy(goal).addScaledVector(delta.add(pull), fade);
}
function follow(viewer, dt) {
  const { target, dir, far } = wanted(viewer), { camera, controls } = viewer;
  dir.applyAxisAngle(SPIN, calm.matches ? 0 : Math.sin(run.clock * 0.22) * 0.14);
  const goal = target.clone().addScaledVector(dir, far);
  if (calm.matches) { spring.eye.set(0, 0, 0); spring.aim.set(0, 0, 0); if (goal.distanceToSquared(camera.position) < 1e-12) return; controls.target.copy(target); camera.position.copy(goal); return viewer.invalidate(); }
  damp(controls.target, target, spring.aim, dt);
  damp(camera.position, goal, spring.eye, dt);
  viewer.invalidate();
}
function openCamera() {
  const { target, dir, far } = wanted(run.viewer);
  spring.eye.set(0, 0, 0); spring.aim.set(0, 0, 0);
  run.viewer.flyToPose(target.clone().addScaledVector(dir, far).toArray(), target.toArray(), 900);
}

// Mouvement du corps entier : la camera tourne autour, et se rapproche de ce que l'etape decrit.
const near = new THREE.Vector3(), aside = new THREE.Vector3(), PLAN = { full: [null, 1, 0] };
function chase(viewer, dt) {
  const { walker, stage, text, phase, parts } = run, [segment, radius, side] = stage.shots?.[text.phases[phase].id] || PLAN.full, { camera, controls } = viewer;
  run.turn = (run.turn || 0) + dt * 0.15 * run.speed;
  const wide = run.wide ||= viewer.visibleBox(i => viewer.parts[i] && (parts[i].layer === 1 || parts[i].layer === 2)).getSize(new THREE.Vector3());
  aside.set(-1, segment ? 0.12 : 0.1, 0.55).applyAxisAngle(SPIN, run.turn + side);
  if (segment) walker.follow(walker.at[segment], SEGMENT[segment], near); else { walker.follow(walker.at.lombes, SEGMENT.lombes, near); near.y = walker.ground + wide.y * 0.52 + (near.y - walker.at.lombes.y) * 0.6; near.x = 0; }
  const reach = viewer.reach(segment ? new THREE.Vector3(radius, radius, radius) : new THREE.Vector3(0.5, wide.y * 1.06, 0.9), aside.normalize());
  damp(controls.target, near, spring.aim, dt, 2.6);
  damp(camera.position, near.clone().addScaledVector(aside, reach), spring.eye, dt, 1.9);
  viewer.invalidate();
}

// Travelling lent, tant que personne n'a pris la main sur la vue.
const SPIN = new THREE.Vector3(0, 1, 0);
function drift(viewer, now) {
  const dt = Math.max(0, Math.min(0.05, (now - (viewer.cruisedAt || now)) / 1000));
  viewer.cruisedAt = now;
  if (run?.scene && run.viewer === viewer && !run.held && !viewer.renderer.xr.isPresenting) return follow(viewer, dt);
  if (!run || run.viewer !== viewer || !run.playing || run.held || calm.matches || viewer.renderer.xr.isPresenting) return;
  if (run.walker) {
    return chase(viewer, dt);
  }
  run.drift = (run.drift || 0) + dt * run.speed;
  viewer.camera.position.sub(viewer.controls.target).applyAxisAngle(SPIN, Math.sin(run.drift * 0.4) * 0.07 * dt * run.speed).add(viewer.controls.target);
  viewer.invalidate();
}

// Pieces visibles. Dans un mouvement, on peut n'en garder que le membre, ou qu'un seul muscle.
function showScene() {
  if (run.scenario.organ) return;
  const current = run.targets[run.phase], { motion } = run.scenario, { show } = shot(), light = run.viewer.style === 'lumiere';
  // Pieces du complement : l'animation ne les connait pas, mais peut les montrer.
  const { solid: plain, ghost: faint } = run.scenario.more || {}, added = i => { const { en } = app.meta.parts[i]; return plain?.test(en) ? 'solid' : faint?.test(en) ? 'ghost' : false; };
  state.scene = i => {
    const part = run?.parts[i] || app.meta.parts[i], how = part.mute ? added(i) : show(part), solid = current[i]?.solid;
    const muscle = motion && muscleOf(motion, part);
    const away = (run?.focus && motion && !muscle && !run.motion.near(i)) || (run?.only && muscle && !run.only.set.has(i));
    // En lumiere, l'enveloppe de verre reste autour de tout.
    if (light && !run.walker && !how && !solid && /^(skin|ear)$/.test(part.en)) return { shown: true, ghost: true, selected: false };
    if (run?.cut && how === 'ghost') return { shown: false, ghost: false, selected: false }; // seules les pieces utiles sont coupees
    return { shown: (!!how || !!solid) && !away, ghost: how === 'ghost' && !solid, selected: !!run?.exploring && state.selection.has(i) };
  };
  refresh();
}

// La phase est lue a voix haute ; l'animation attend la fin de la phrase pour continuer.
async function speak() {
  const mine = run;
  hush();
  mine.speaking = false;
  if (!soundOn() || !canSpeak() || ['lecturing', 'vitrine', 'lab'].some(c => document.body.classList.contains(c))) return; // en cours, c'est l'enseignant qui parle
  const phase = mine.phase;
  mine.speaking = true;
  await narrate([{ text: mine.text.phases[phase].text, node: $('physio-text') }]);
  if (run === mine && mine.phase === phase) mine.speaking = false;
}

// Corps vivant : le souffle et le battement se superposent a l'etat de base.
// Secondes, choisies pour la lecture. Le laboratoire de l'effort les change (features/ages/labo.js).
const CALM = { breath: 4.6, beat: 0.95, depth: 1, force: 1 };
export const vital = { ...CALM };
export const calmDown = () => Object.assign(vital, CALM);
// Battements et souffles s'additionnent : changer de rythme ne fait pas sauter l'image.
function tickBody(dt) {
  run.clock += dt;
  run.beats = (run.beats || 0) + dt / vital.beat;
  run.breaths = (run.breaths || 0) + dt / vital.breath;
}
// Contraction du coeur, de 0 a 1.
function heartbeat() {
  return calm.matches ? 0 : Math.exp(-((((run.beats || 0) % 1 - 0.14) / 0.09) ** 2)) * vital.force;
}
function live() {
  const { viewer, targets, breathing, parts, scenario } = run;
  const air = calm.matches ? 0 : (0.5 - 0.5 * Math.cos((run.breaths || 0) * Math.PI * 2)) * vital.depth;
  const beat = heartbeat();
  viewer.parts.forEach((item, i) => {
    if (!item) return;
    const now = targets[0][i], full = breathing[i];
    const scale = now.scale.clone().lerp(full.scale, air);
    if (scenario.beating(parts[i])) scale.multiplyScalar(1 - 0.075 * beat);
    setEffect(item, { glow: now.glow, flow: now.flow, alpha: now.alpha, scale, shift: now.shift.clone().lerp(full.shift, air) });
  });
  viewer.invalidate();
}

// Marche, course, saut : la pose du moment, le sol qui defile, les muscles actifs.
function stride() {
  const { viewer, walker, track, stage, scenario, parts } = run, t = stage.loop ? run.cycle % 1 : Math.min(1, run.cycle % 1.12);
  const flight = stage.flights.findIndex(([a, b]) => t > a && t < b);
  let rise;
  if (flight >= 0) { const [a, b] = stage.flights[flight], [from, to] = run.flying[flight], u = (t - a) / (b - a); rise = from + (to - from) * u + 4 * stage.height * u * (1 - u); }
  const pose = stage.pose(t, walker.ref);
  let foot = walker.set(pose, rise), back = [0, 0];
  if (stage.placed) { run.steps?.update(t); run.ball?.update(t); if (run.steps) back = [-2 * STEP.rise * (run.stepped || 0), -2 * STEP.depth * (run.stepped || 0)]; }
  else if (stage.still) foot = walker.set(pose, rise, stand(walker));
  else if (run.playing && flight < 0 && run.foot?.side === foot.side) run.pace = foot.z - run.foot.z;
  if (!stage.still && !stage.placed && run.playing) { track.scroll(run.pace || 0); back = [0, run.pace || 0]; }
  run.foot = foot;
  // Rubans : seulement quand le mouvement coule ; un saut dans le temps les efface.
  for (const { ribbon, at, segment } of run.ribbons) { if (run.playing) ribbon.push(walker.follow(at, segment, trace), back); else ribbon.clear(); }
  const calmed = viewer.style === 'lumiere' ? -0.45 : 0;
  viewer.parts.forEach((item, i) => {
    if (!item || (parts[i].layer !== 1 && parts[i].layer !== 2)) return;
    const on = parts[i].layer === 1 ? activity(scenario.gait, parts[i].en, t) : 0;
    const effect = rest();
    effect.flex = on;
    effect.glow = on > 0.01 ? [...ACTING, 0.15 + 0.95 * on] : [0, 0, 0, parts[i].layer === 1 ? calmed : 0];
    setEffect(item, effect);
  });
  if (document.activeElement !== $('physio-scrub') || run.playing) $('physio-scrub').value = Math.round(t * 1000);
  if (!child && !document.body.classList.contains('vitrine')) drawFrieze($('physio-frieze'), scenario.gait, t);
  viewer.invalidate();
}
const trace = new THREE.Vector3();
// Escalier, ballon, rubans ; et le milieu de chaque muscle, d'ou il s'epaissit.
function dressStage() {
  const { viewer, walker, stage, scenario, parts, track } = run, { at, ref } = walker, long = new THREE.Vector3();
  viewer.parts.forEach((item, i) => { if (item && parts[i].layer === 1) item.solid.userData.uniforms.uBelly.value.set(...item.center.toArray(), Math.max(0.01, item.box.getSize(long).length() / 2)); });
  for (const piece of run.set || []) piece.dispose();
  run.set = [];
  if (scenario.gait === 'escalier') {
    track.mesh.visible = false;
    const foot = stage.pose(0, ref).right.ball;
    run.steps = createStairs(viewer, ref, [foot[0] - (ref.ball[0] - walker.ground), foot[1] - 0.035]);
    run.set.push(run.steps);
  } else if (stage.placed) track.power = 0.55;
  if (scenario.gait === 'tir') {
    walker.set(stage.pose(stage.contact, ref));
    const toe = walker.follow(at['right orteils'], SEGMENT['right pied']);
    run.ball = createBall(viewer, new THREE.Vector3(toe.x, Math.max(walker.ground + 0.11, toe.y + 0.03), toe.z + 0.15), stage.contact);
    run.set.push(run.ball);
  }
  const ribbon = (name, segment, color) => { const r = createRibbon(viewer, color); run.set.push(r); return { ribbon: r, at: at[name], segment: SEGMENT[segment] }; };
  run.ribbons = scenario.gait === 'accroupi' ? [] : [ribbon('right pied', 'right pied', '#ffa23c'), ribbon('left main', 'left main', '#59c8ff')];
}
const ACTING = [1, 0.34, 0.02], ball = new THREE.Vector3();
// Saut sur place : l'avant du pied reste a la verticale de sa place de depart.
const stand = walker => { const at = walker.at['right orteils']; return at.z - walker.follow(at, SEGMENT['right pied'], ball).z; };

// Position de l'articulation dans la phase, de 0 a 1.
function pose(fraction) {
  const [from, to] = JOINTS[run.scenario.motion].phases[run.text.phases[run.phase].id], mix = (a, b) => a + (b - a) * fraction;
  run.motion.set(Array.isArray(from) ? from.map((a, i) => mix(a, to[i])) : mix(from, to));
  $('physio-scrub').value = Math.round(fraction * 1000);
}

// progress : avancement dans la phase, de 0 (depart de la precedente) a 1 (objectif atteint).
function apply(progress) {
  if (run.scenario.live) return live();
  if (run.walker) return stride();
  const { viewer, targets, phase } = run;
  if (run.motion) pose(calm.matches ? 1 : smooth((progress - 0.06) / 0.7));
  // Un cas ne boucle pas : sa premiere etape part de l'etat sain. « Sain » montre cet etat sans perdre sa place.
  const at = run.healthy ? 0 : phase;
  const previous = targets[run.scene ? Math.max(0, at - 1) : (phase + targets.length - 1) % targets.length], current = targets[at];
  const move = calm.matches ? 1 : smooth(progress / 0.65), light = calm.matches ? 1 : smooth(progress * 5);
  const beat = run.playing && !calm.matches ? Math.sin(performance.now() / 220) : 0;
  viewer.parts.forEach((item, i) => {
    if (!item) return;
    const a = previous[i], b = current[i];
    const mix = (x, y, t) => x + (y - x) * t;
    setEffect(item, {
      glow: b.glow.map((value, k) => mix(a.glow[k], value, light)),
      flow: b.flow,
      alpha: run.cut ? 1 : mix(a.alpha, b.alpha, light), // une section se lit dans une matiere pleine
      scale: a.scale.clone().lerp(b.scale, move).multiplyScalar((1 + b.pulse * beat) * (run.scenario.beating?.(run.parts[i]) ? 1 - 0.075 * heartbeat() : 1)),
      shift: a.shift.clone().lerp(b.shift, move),
    });
  });
  if (run.scene) {
    run.scene.update(run.healthy ? 0.5 : phase + Math.min(0.9999, progress), run.clock);
    if (document.activeElement !== $('physio-time') || run.playing) $('physio-time').value = Math.round((phase + progress) * 1000);
  }
  run.props?.update(run.text.phases[phase].id, calm.matches ? 1 : progress, run.clock);
  viewer.invalidate();
}

function stepFlow(dt) {
  run.viewer.flow?.step(dt);
  if (!run.sane) return;
  // Le debit de la moitie saine se lit sur la scene placee a l'etat sain ; la moitie malade la remet a l'instant voulu.
  const T = run.phase + progressNow();
  run.scene.update(0.5, run.clock); run.sane.step(dt); run.scene.update(Math.min(run.text.phases.length - 1e-4, T), run.clock);
}
function frame(viewer, now) {
  if (!run || run.viewer !== viewer) return;
  // Un autre organe a ete ouvert : l'animation n'a plus d'objet.
  if (run.scenario.organ && (!inStudio() || app.studio.organ?.id !== run.scenario.organ)) return stopPhysiology();
  if (run.scene) { drawNotes(viewer, run.exploring || run.cut ? [] : run.scene.notes, run.healthy ? 0.5 : run.phase + progressNow()); if (!run.scenario.organ && now - (run.mapped || 0) > 90) { run.mapped = now; drawMap(viewer, run.parts); } }
  if (now - run.last < (run.walker ? 15 : 33)) return;
  const dt = Math.min(0.1, (now - run.last) / 1000);
  run.last = now;
  // En pause, un cas continue de battre et de respirer : seul son deroulement s'arrete.
  if (run.scene && !run.playing && !calm.matches) {
    tickBody(dt * run.speed);
    wave.uFlowTime.value += dt * run.speed;
    stepFlow(dt * run.speed);
    apply(progressNow());
  }
  if (run.playing) {
    run.elapsed += dt * run.speed;
    if (run.walker) { run.stepped = dt * run.speed / run.stage.seconds; run.cycle += run.stepped; }
    tickBody(dt * run.speed);
    wave.uFlowTime.value += dt * run.speed;
    // Coeur rapide : l'eclat de chaque battement baisse, pour ne jamais clignoter fort plus de trois fois par seconde.
    wave.uLive.value = run.scenario.beating && !calm.matches ? Math.min(1, vital.beat / CALM.beat) ** 2 : 0;
    wave.uBeat.value = (((run.beats || 0) + 0.86) % 1) * vital.beat;
    stepFlow(dt * run.speed);
    if (run.elapsed >= pace() && !run.speaking && !run.scenario.live) {
      if (!run.scene || run.phase < run.text.phases.length - 1) return showPhase(run.phase + 1);
      // Fin du cas : on s'arrete sur la derniere image, sans revenir brutalement au debut.
      run.playing = false; run.ended = true; $('physio-play').textContent = 'Revoir';
    }
    apply(Math.min(1, run.elapsed / pace()));
  }
  if (run.scenario.trace) {
    const [from, to] = run.scenario.trace[run.text.phases[run.phase].id];
    drawTrace($('physio-trace'), from + (to - from) * (run.playing ? Math.min(1, run.elapsed / SECONDS) : 1));
  }
}

// Organe dont l'animation « irrigation » montre les vaisseaux : toutes les pieces de la structure doivent en faire partie.
function suppliedBy(concept) {
  const phases = info('irrigation')?.phases.map(p => p.id) || [];
  return phases.find(id => concept.els.every(i => SUPPLY[id].organ(original(app.meta.parts)[i])));
}

// Raccourci propose sur la fiche des organes qui ont une animation.
const OF_ORGAN = { coeur: ['coeur', 'Voir le cycle cardiaque'], poumons: ['respiration', 'Voir la respiration'], digestif: ['digestion', 'Voir la digestion'] };
export function physiologyButton(organ) {
  const [id, label] = OF_ORGAN[organ] || [];
  if (!id) return [];
  const button = el('button', label, { className: 'primary wide', onclick: () => startPhysiology(id) });
  button.dataset.physio = id;
  return [button];
}

// ---- S'arreter en chemin : une structure cliquee ouvre sa fiche, puis on reprend exactement au meme instant.
let bookmark = null;
export function exploreAt(index) {
  if (!run?.scene || run.scenario.organ || index == null) return false;
  const concept = conceptAt(index);
  run.playing = false; hush(); run.speaking = false;
  $('physio-play').textContent = 'Lecture';
  bookmark = { id: run.text.id, title: run.text.title, T: run.phase + progressNow() };
  run.exploring = true; run.held = true;
  document.body.classList.add('exploring');
  $('physio-resume').textContent = `Reprendre : ${bookmark.title}`;
  $('physio-resume').hidden = false;
  state.selection = new Set(concept.els);
  showSheet(concept);
  showScene();
  return true;
}
async function resume() {
  const { id, T } = bookmark;
  $('physio-resume').hidden = true;
  if (run?.text.id !== id) { await startPhysiology(id); if (run?.text.id !== id) return; }
  run.exploring = false;
  document.body.classList.remove('exploring');
  state.selection = new Set();
  showSheet(null);
  seek(T, true);
  showScene();
  run.playing = true; run.last = performance.now();
  $('physio-play').textContent = 'Pause';
}

// ---- Pour les cours : lancer une animation a un instant donne (part de 0 a 1), la suspendre.
export const animations = () => scenarios().map(({ id, title }) => ({ id, title }));
export async function playFrom(id, part = 0) {
  if (!info(id)) return toast('Cette animation n’existe pas pour ce corps.');
  await startPhysiology(id);
  if (run?.text.id !== id) return;
  const T = part * run.text.phases.length;
  if (run.scene) { seek(Math.min(run.text.phases.length - 0.01, T), true); run.playing = !calm.matches; run.last = performance.now(); } else showPhase(Math.min(run.text.phases.length - 1, Math.floor(T)));
}
// Place un mouvement a une position donnee, a l'arret.
export function scrubTo(part) {
  if (!run?.motion) return;
  if (run.playing) { run.playing = false; $('physio-play').textContent = 'Lecture'; hush(); run.speaking = false; }
  apply(1); pose(part);
  run.viewer.invalidate();
}
export function togglePlay() { if (!run) return false; $('physio-play').click(); return !!run?.playing; }

const kindOfScenario = id => { const s = SCENARIOS[id]; return s.journey ? 'journey' : s.motion || s.gait ? 'motion' : s.clinical ? 'clinical' : 'other'; };
// Pour la galerie : genre, nombre d'etapes, et de quoi chercher.
export const animationKinds = () => scenarios().map(s => ({ id: s.id, title: s.title, kind: kindOfScenario(s.id), steps: s.phases.length, words: s.phases.map(p => p.title).join(' ') }));

export function bindPhysiology() {
  const buttons = where => scenarios().map(s => {
    const button = el('button', null, { onclick: () => startPhysiology(s.id) });
    button.dataset.physio = s.id;
    const kind = SCENARIOS[s.id]?.motion || SCENARIOS[s.id]?.gait ? 'mouvement' : SCENARIOS[s.id]?.live ? 'en continu' : `${s.phases.length} phases`;
    button.append(el('span', s.title), where ? el('small', kind) : '');
    return button;
  });
  const kindOf = b => kindOfScenario(b.dataset.physio), isMotion = b => kindOf(b) === 'motion';
  $('physio-list').replaceChildren(...buttons(true).filter(b => kindOf(b) === 'other'));
  $('clinic-list').replaceChildren(...buttons(true).filter(b => kindOf(b) === 'clinical'));
  $('journey-list').replaceChildren(...buttons(true).filter(b => kindOf(b) === 'journey'));
  bindUnderstanding();
  $('physio-resume').onclick = resume;
  $('physio-explore').onclick = () => { if (run.playing) $('physio-play').click(); toast('Cliquez une structure pour ouvrir sa fiche.'); };
  $('motion-list').replaceChildren(...buttons(false).filter(isMotion));
  $('pop-physio-list').replaceChildren(...buttons(false));
  $('btn-physio').onclick = () => popover('pop-physio');
  // Dans un cas, on se place au milieu de l'etape voulue : c'est la que son geste se voit.
  const stepTo = n => { run.playing = false; if (run.scene) seek(Math.min(run.text.phases.length - 1, Math.max(0, n)) + 0.8); else showPhase(n); };
  $('physio-prev').onclick = () => stepTo(run.phase - 1);
  $('physio-next').onclick = () => stepTo(run.phase + 1);
  $('physio-time').oninput = e => { run.playing = false; hush(); run.speaking = false; seek(Number(e.target.value) / 1000, true); };
  $('physio-healthy').onclick = () => { run.healthy = !run.healthy; $('physio-healthy').setAttribute('aria-pressed', String(run.healthy)); $('physio-healthy').textContent = run.healthy ? 'Voir malade' : 'Voir sain'; apply(progressNow()); };
  $('physio-split').onclick = () => splitView(!run.split);
  $('film-stop').onclick = () => stopRecording(false);
  $('physio-video').onclick = () => (recording() ? stopRecording(false) : record());
  $('physio-cut').onclick = () => { run.cut = !run.cut; $('physio-cut').setAttribute('aria-pressed', String(run.cut)); dress(); showScene(); cutCase(); run.held = false; apply(progressNow()); };
  $('physio-play').onclick = () => {
    if (run.scene) {
      if (run.ended) { run.ended = false; run.playing = true; run.last = performance.now(); return showPhase(0); }
      run.playing = !run.playing; run.last = performance.now();
      $('physio-play').textContent = run.playing ? 'Pause' : 'Lecture';
      if (run.playing) speak(); else { hush(); run.speaking = false; }
      return;
    }
    run.playing = !run.playing;
    run.last = performance.now();
    $('physio-play').textContent = run.playing ? 'Pause' : 'Lecture';
    if (!run.playing) { hush(); run.speaking = false; if (!run.scenario.live && !run.motion) apply(1); } else { run.elapsed = 0; speak(); }
  };
  $('physio-reset').onclick = () => {
    run.only = null;
    run.focus = false;
    run.playing = !calm.matches;
    $('physio-focus').setAttribute('aria-pressed', 'false');
    for (const b of $('physio-muscles').querySelectorAll('button')) b.setAttribute('aria-pressed', 'false');
    run.ended = run.healthy = run.cut = false;
    setupCase();
    showPhase(0);
    if (run.scene) openCamera();
    else if (!run.scenario.shots) aim();
  };
  $('physio-light').onclick = () => { write(LIGHT, lightOn() ? 0 : 1); dress(); if (run.walker) dressStage(); showScene(); cutCase(); apply(run.playing || run.scene ? progressNow() : 1); };
  $('btn-voyage').onclick = () => startPhysiology('voyage');
  $('physio-focus').onclick = () => {
    run.focus = !run.focus;
    $('physio-focus').setAttribute('aria-pressed', String(run.focus));
    showScene();
  };
  $('physio-scrub').oninput = e => {
    if (!run?.motion && !run?.walker) return;
    if (run.playing) { run.playing = false; $('physio-play').textContent = 'Lecture'; hush(); run.speaking = false; }
    const value = Number(e.target.value) / 1000;
    if (run.walker) { run.cycle = Math.min(0.9999, value); return apply(1); }
    apply(1); // les couleurs de la phase
    pose(value);
    run.viewer.invalidate();
  };
  const sound = () => {
    $('physio-sound').hidden = !canSpeak();
    $('physio-sound').classList.toggle('on', soundOn());
    $('physio-sound').setAttribute('aria-pressed', String(soundOn()));
    $('physio-sound').textContent = soundOn() ? 'Voix activée' : 'Voix coupée';
  };
  $('physio-sound').onclick = () => { setSound(!soundOn()); sound(); if (run) { run.speaking = false; if (soundOn()) speak(); } };
  onVoices(sound);
  sound();
  // Depuis la fiche d'un muscle : le voir agir.
  sheetExtensions.push(concept => {
    const sides = !female && concept ? concept.els.slice(0, 12).map(i => app.meta.parts[i].en.replace(/\bleft\b/, 'right')) : [];
    const [joint] = sides.flatMap(jointsOf);
    $('act-motion').hidden = !joint;
    $('act-motion').onclick = () => startPhysiology(joint);
    // Depuis la fiche d'un organe : les vaisseaux qui le desservent.
    const organ = concept && suppliedBy(concept);
    $('act-vessels').hidden = !organ;
    $('act-vessels').onclick = () => startPhysiology('irrigation', info('irrigation').phases.findIndex(p => p.id === organ));
  });
  $('physio-speed').onchange = e => { if (run) run.speed = Number(e.target.value); };
  $('physio-quit').onclick = () => {
    const viewer = run?.viewer;
    stopPhysiology();
    viewer?.flyTo(viewer.visibleBox());
  };
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && run) { e.preventDefault(); $('physio-quit').click(); } }, true);
  onLeave(stopPhysiology);
  addCommands(() => scenarios().map(s => ({ group: 'Physiologie', title: s.title, keywords: 'animation fonctionnement', run: () => startPhysiology(s.id) })));
}
