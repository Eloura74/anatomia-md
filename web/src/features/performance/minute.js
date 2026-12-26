// Test d'une minute : cinq scenes representatives, mesurees image par image sur cet appareil. Rien n'est envoye.
import { Vector3 } from 'three';
import { app, state, initialState } from '../../core/app.js';
import { $ } from '../../core/dom.js';
import { toast } from '../../core/toast.js';
import { setMode, leaveModes, closePopovers } from '../../body/modes.js';
import { showSheet } from '../../body/selection.js';
import { refresh } from '../../body/visibility.js';
import { addCommands } from '../commands.js';
import { startPhysiology, stopPhysiology } from '../physiology/player.js';
import { hush, setSound, soundOn } from '../speech.js';
import { rendererName } from '../../engine/gpu.js';
import { summarize, worst } from './stats.js';

const UP = new Vector3(0, 1, 0), fr = (n, digits = 1) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits });
let running = null;

// Tourne autour du sujet, en s'approchant et en s'eloignant si besoin.
const orbit = near => (viewer, start, t) => {
  const { camera, controls } = viewer, zoom = near ? 1 - 0.6 * Math.sin(Math.PI * t) : 1;
  camera.position.copy(start).multiplyScalar(zoom).applyAxisAngle(UP, t * Math.PI * 2).add(controls.target);
  camera.lookAt(controls.target);
};
const wholeBody = () => { stopPhysiology(); Object.assign(state, initialState()); refresh(); app.viewer.flyTo(app.viewer.visibleBox(), new Vector3(0.16, 0.04, 1), true); };
const SCENES = [
  { name: 'Corps entier, rotation', before: wholeBody, move: orbit(false) },
  { name: 'Approche et recul', before: wholeBody, move: orbit(true) },
  { name: 'Coupe qui traverse le corps', before: () => { wholeBody(); state.clip.axis = 2; }, move: (viewer, start, t) => { state.clip.position = 0.1 + 0.8 * t; refresh(); } },
  { name: 'Corps vivant, rendu lumière', before: () => startPhysiology('vivant') },
  { name: 'Cas clinique, infarctus', before: () => startPhysiology('infarctus') },
];

function play(viewer, move, ms) {
  return new Promise((resolve, reject) => {
    const start = viewer.camera.position.clone().sub(viewer.controls.target), times = [];
    let done = false;
    const end = error => { if (done) return; done = true; clearTimeout(guard); setTimeout(() => viewer.onFrame.splice(viewer.onFrame.indexOf(hook), 1)); if (error) reject(error); else resolve(times); };
    const hook = now => {
      if (done) return;
      if (running.stop) return end(new Error(running.stop));
      times.push(now);
      const t = Math.min(1, (now - times[0]) / ms);
      move?.(viewer, start, t);
      viewer.invalidate();
      if (t === 1 && times.length > 3) end();
    };
    const guard = setTimeout(() => end(new Error('La mesure a pris trop de temps.')), ms * 4 + 30000);
    viewer.onFrame.push(hook);
    viewer.invalidate();
  });
}

export async function runMinute(seconds = 60) {
  if (running) return;
  if (app.viewer.loading) return toast('Attendez la fin du chargement, puis relancez le test.');
  running = { stop: '' };
  const { viewer } = app, auto = viewer.auto, sound = soundOn(), pill = $('perf-pill'), before = pill.textContent, results = [];
  const cancel = why => () => { if (running) running.stop = why; };
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel('Test arrêté.')(); } }, hidden = () => { if (document.hidden) cancel('La page a été masquée pendant la mesure.')(); };
  window.addEventListener('keydown', key, true);
  document.addEventListener('visibilitychange', hidden);
  let error = null;
  try {
    await setMode('body');
    leaveModes(); closePopovers(); showSheet(null);
    $('prefs').hidden = true;
    if (sound) setSound(false);
    viewer.auto = false; // la qualite ne doit pas changer pendant la mesure
    pill.hidden = false;
    for (const [i, scene] of SCENES.entries()) {
      pill.textContent = `Test de fluidité ${i + 1} sur ${SCENES.length} : ${scene.name}. Échap pour arrêter.`;
      await scene.before();
      const times = await play(viewer, scene.move, seconds * 1000 / SCENES.length);
      viewer.renderer.render(viewer.scene, viewer.camera);
      const { calls, triangles } = viewer.renderer.info.render;
      results.push({ name: scene.name, ...summarize(times), worst: worst(times), calls, triangles });
    }
  } catch (e) { error = e; }
  finally {
    window.removeEventListener('keydown', key, true);
    document.removeEventListener('visibilitychange', hidden);
    running = null;
    pill.hidden = true; pill.textContent = before;
    wholeBody(); hush();
    if (sound) setSound(true);
    viewer.auto = auto;
    report(results, error, seconds);
  }
  return results;
}

function report(results, error, seconds) {
  const { viewer } = app, { canvas } = viewer, box = $('perf-result');
  const text = error ? [`${error.message} Relancez le test.`] : [
    `Anatomia MD, test de fluidité de ${fr(seconds, 0)} s, ${new Date().toLocaleString('fr-FR')}`,
    ...results.map(r => `${r.name} : ${fr(r.fps)} images/s (5 % les plus lentes : ${fr(r.low)} ; pire arrêt : ${fr(r.worst, 0)} ms) ; ${fr(1000 / r.fps)} ms par image, ${r.calls} appels de rendu, ${fr(r.triangles / 1e6)} M de triangles`),
    `Vue de ${canvas.clientWidth} × ${canvas.clientHeight} px à ${fr(window.devicePixelRatio || 1, 2)}×, qualité ${viewer.ultra ? 'Ultra' : viewer.quality ? 'haute' : 'économe'}`,
    `${rendererName(viewer.renderer.getContext())} ; ${viewer.renderer.capabilities.isWebGL2 ? 'WebGL 2' : 'WebGL 1'}, textures jusqu’à ${viewer.renderer.capabilities.maxTextureSize} px, ${viewer.renderer.info.memory.geometries} maillages et ${viewer.renderer.info.memory.textures} textures en mémoire`,
    'La mesure ne peut pas dépasser la fréquence de l’écran.',
  ];
  const lines = text.map((t, i) => Object.assign(document.createElement('p'), { textContent: t, className: i ? '' : 'main' }));
  if (!error) {
    const copy = Object.assign(document.createElement('button'), { id: 'perf-copy', textContent: 'Copier le résultat', className: 'wide' });
    copy.onclick = () => navigator.clipboard.writeText(text.join('\n')).then(() => toast('Résultat copié.'), () => toast('La copie a été refusée par le navigateur.'));
    lines.push(copy);
  }
  box.hidden = false;
  box.replaceChildren(...lines);
  $('prefs').hidden = false;
  $('btn-look').setAttribute('aria-expanded', 'true');
  $('btn-look').classList.add('on');
  box.scrollIntoView({ block: 'nearest' });
}

export function bindMinute() {
  $('perf-minute').onclick = () => runMinute();
  addCommands(() => [{ group: 'Réglage', title: 'Test de fluidité d’une minute', keywords: 'performance images seconde rapport copier', run: () => runMinute() }]);
}
