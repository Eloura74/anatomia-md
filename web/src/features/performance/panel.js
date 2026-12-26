// Test de fluidite : une rotation complete mesuree sur cet appareil, puis la qualite est reglee en consequence.
import { Vector3 } from 'three';
import { app } from '../../core/app.js';
import { $ } from '../../core/dom.js';
import { toast } from '../../core/toast.js';
import { addCommands } from '../commands.js';
import { activeViewer } from '../render-mode.js';
import { isSoftware, rendererName } from '../../engine/gpu.js';
import { summarize, feel, recommend } from './stats.js';

const SECONDS = 4;
const UP = new Vector3(0, 1, 0);
const LABELS = { ultra: 'Ultra', auto: 'Automatique', eco: 'Économe' };
const fr = (n, digits = 1) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits });
let running = false;

// Fait faire un tour a la camera et releve l'heure de chaque image dessinee.
function turn(viewer) {
  return new Promise((resolve, reject) => {
    const { camera, controls } = viewer;
    const start = camera.position.clone().sub(controls.target);
    const times = [];
    const end = error => {
      clearTimeout(guard);
      document.removeEventListener('visibilitychange', hidden);
      // Retrait differe : la boucle de rendu parcourt encore la liste.
      setTimeout(() => viewer.onFrame.splice(viewer.onFrame.indexOf(hook), 1));
      camera.position.copy(controls.target).add(start);
      controls.update();
      viewer.invalidate();
      if (error) reject(error); else resolve(times);
    };
    const hidden = () => { if (document.hidden) end(new Error('La page a été masquée pendant la mesure.')); };
    let done = false;
    const hook = now => {
      if (done) return;
      times.push(now);
      const progress = Math.min(1, (now - times[0]) / (SECONDS * 1000));
      camera.position.copy(start).applyAxisAngle(UP, progress * Math.PI * 2).add(controls.target);
      camera.lookAt(controls.target);
      viewer.invalidate();
      if (progress === 1 && times.length > 3) { done = true; end(); }
    };
    const guard = setTimeout(() => { done = true; end(new Error('La mesure a pris trop de temps.')); }, 60000);
    document.addEventListener('visibilitychange', hidden);
    viewer.onFrame.push(hook);
  });
}

async function sample(viewer, quality) {
  viewer.setQuality(quality);
  viewer.auto = false; // la qualite ne doit pas changer pendant la mesure
  return summarize(await turn(viewer));
}

// Temps d'une image nette (celle affichee quand la vue est au repos).
function sharpTime(viewer) {
  const gl = viewer.renderer.getContext();
  const pixel = new Uint8Array(4);
  const start = performance.now();
  viewer.render(true);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // attend que la carte ait fini
  return performance.now() - start;
}

function facts(viewer) {
  viewer.renderer.render(viewer.scene, viewer.camera);
  const { canvas } = viewer;
  return {
    renderer: rendererName(viewer.renderer.getContext()),
    size: `${canvas.clientWidth} × ${canvas.clientHeight}`,
    triangles: viewer.renderer.info.render.triangles,
  };
}

export async function runTest() {
  if (running) return;
  if (app.viewer.loading) return toast('Attendez la fin du chargement, puis relancez le test.');
  running = true;
  const viewer = activeViewer();
  const panel = $('prefs'), look = $('btn-look');
  panel.hidden = true; // sa transparence floutee fausserait la mesure
  $('perf-pill').hidden = false;
  try {
    const full = await sample(viewer, 'haute');
    const details = facts(viewer);
    const sharp = sharpTime(viewer);
    const eco = full.fps < 45 ? await sample(viewer, 'eco') : null;
    // Grande marge en haute : on essaie Ultra, garde seulement s'il reste fluide.
    const ultra = full.fps >= 55 && !viewer.software ? await sample(viewer, 'ultra') : null;
    const chosen = ultra?.fps >= 50 ? 'ultra' : recommend(full, eco);
    app.prefs.set('quality', chosen);
    show({ full, eco, ultra, chosen, sharp, ...details });
  } catch (error) {
    app.prefs.set('quality', app.prefs.get().quality);
    show({ error: error.message });
  } finally {
    running = false;
    $('perf-pill').hidden = true;
    panel.hidden = false;
    look.setAttribute('aria-expanded', 'true');
    look.classList.add('on');
    $('perf-result').scrollIntoView({ block: 'nearest' });
  }
}

function show(result) {
  const box = $('perf-result');
  const line = (text, className) => Object.assign(document.createElement('p'), { textContent: text, className: className || '' });
  box.hidden = false;
  if (result.error) return box.replaceChildren(line(`${result.error} Relancez le test.`));
  const { full, eco, ultra, chosen, sharp, renderer, size, triangles } = result;
  const lines = [line(`${feel((chosen === 'eco' ? eco : chosen === 'ultra' ? ultra : full).fps)} : ${fr(full.fps)} images par seconde en qualité haute (les plus lentes : ${fr(full.low)}).`, 'main')];
  if (eco) lines.push(line(`En qualité économe : ${fr(eco.fps)} images par seconde.`));
  if (ultra) lines.push(line(`En qualité Ultra : ${fr(ultra.fps)} images par seconde (les plus lentes : ${fr(ultra.low)}).`));
  lines.push(line(`Qualité réglée sur « ${LABELS[chosen]} ».`));
  if (isSoftware(renderer)) lines.push(line('L’image est dessinée sans la carte graphique : aucun réglage de l’atlas n’y changera grand-chose.'));
  const detail = `Vue de ${size} px à ${fr(window.devicePixelRatio || 1, 2)}× · ${fr(triangles / 1e6)} M de triangles · image nette au repos : ${fr(sharp, 0)} ms · ${renderer}`;
  lines.push(line(detail, 'hint'), line('La mesure ne peut pas dépasser la fréquence de l’écran.', 'hint'));
  const copy = Object.assign(document.createElement('button'), { textContent: 'Copier le résultat', className: 'wide' });
  copy.onclick = () => navigator.clipboard.writeText([...lines.map(p => p.textContent), new Date().toLocaleString('fr-FR')].join('\n'))
    .then(() => toast('Résultat copié.'), () => toast('La copie a été refusée par le navigateur.'));
  const help = isSoftware(renderer) && Object.assign(document.createElement('button'), { textContent: 'Comment corriger', className: 'wide', onclick: showGpuHelp });
  box.replaceChildren(...lines, ...(help ? [help] : []), copy);
}

const showGpuHelp = () => $('gpu-help').showModal();

export function bindPerformance() {
  $('perf-run').onclick = runTest;
  // Averti des l'ouverture : sans cela, on croit que l'atlas est lent.
  $('gpu-pill').hidden = !app.viewer.software;
  $('gpu-pill').onclick = showGpuHelp;
  addCommands(() => [{ group: 'Réglage', title: 'Tester la fluidité et régler la qualité', keywords: 'performance images seconde lent saccade', run: runTest }]);
}
