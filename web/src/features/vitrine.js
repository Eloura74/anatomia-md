// Mode vitrine : l'application se presente toute seule, en boucle, pour un salon, un accueil ou un rendez-vous.
// Un geste ou une touche rend la main. Rien n'est enregistre, aucune voix ne se declenche.
import * as THREE from 'three';
import { app, state, PRESETS } from '../core/app.js';
import { $, el } from '../core/dom.js';
import { female } from '../body/sex.js';
import { child } from '../core/level.js';
import { leaveModes, setMode, syncClip } from '../body/modes.js';
import { preset } from '../body/systems.js';
import { reset } from '../body/selection.js';
import { refresh } from '../body/visibility.js';
import { startPhysiology, stopPhysiology } from './physiology/player.js';
import { addCommands } from './commands.js';
import { hush } from './speech.js';

// Le texte est en bas a gauche : le modele se tient a droite (au-dessus, sur un telephone).
const aside = () => { const wide = window.innerWidth > window.innerHeight; app.viewer.shift(wide ? -0.3 : 0, wide ? 0.06 : 0.24); };
const SPIN = new THREE.Vector3(0, 1, 0);
let run = null;
export const showing = () => run && { step: run.n, title: $('vitrine-title').textContent };

const body = async (n, direction = [0.16, 0.04, 1]) => {
  stopPhysiology();
  await setMode('body');
  leaveModes(); reset(); preset(PRESETS[n]); aside();
  app.viewer.flyTo(app.viewer.visibleBox(), new THREE.Vector3(...direction));
};
const cut = async () => {
  await body(0, [0.45, 0.75, 1]);
  Object.assign(state.clip, { axis: 1, position: 0.98, tilt: 0.5, flip: false });
  refresh();
  return t => { state.clip.position = 0.97 - 0.34 * t * t * (3 - 2 * t); app.viewer.setClip(1, state.clip.position, false, 0.5); };
};
// [titre, texte, duree en secondes, mise en scene]. La mise en scene peut renvoyer une fonction du temps (0 a 1).
const STEPS = () => [
  ['Le corps humain, pièce par pièce', `${app.meta.parts.length} structures à tourner, isoler, ouvrir et comprendre.`, 9, () => body(0)],
  ...(female ? [] : [['Il marche', 'Chaque muscle s’allume au moment où il travaille.', 13, () => startPhysiology('marche')]]),
  ['Ouvrir partout', 'Une coupe nette, à n’importe quel niveau, dans n’importe quel sens.', 11, cut],
  ['Un cœur qui bat, des poumons qui respirent', `${app.meta.physiology.length} animations, de la digestion à la marche.`, 12, () => startPhysiology('vivant')],
  ['Comprendre une maladie', 'De l’état sain au traitement, étape par étape.', 16, () => startPhysiology('infarctus')],
  ...(female ? [] : [['Il court', 'Au ralenti, à votre rythme, ou image par image.', 11, () => startPhysiology('course')], ['Il joue', 'Une jambe porte, l’autre frappe : chacune a ses muscles.', 9, () => startPhysiology('tir')]]),
  ['Pour chaque âge', 'Primaire, collège, lycée, université : la même anatomie, quatre façons d’apprendre.', 11, () => (female ? body(1) : startPhysiology('saut'))],
];

async function play(n) {
  const mine = run, list = STEPS();
  mine.n = n % list.length;
  const [title, text, seconds, set] = list[mine.n], box = $('vitrine-words');
  box.classList.remove('in');
  mine.live = null;
  const live = await set();
  if (run !== mine) return;
  aside();
  hush();
  $('vitrine-title').textContent = title; $('vitrine-text').textContent = text;
  void box.offsetWidth; box.classList.add('in');
  $('vitrine-bar').replaceChildren(...list.map((_, i) => el('i', null, { className: i < mine.n ? 'past' : i === mine.n ? 'now' : '' })));
  $('vitrine-bar').style.setProperty('--length', `${seconds}s`);
  Object.assign(mine, { live: typeof live === 'function' ? live : null, start: performance.now(), seconds, own: !document.body.classList.contains('physiology') });
}

export async function startVitrine() {
  if (run) return;
  const { viewer } = app;
  run = { n: 0, margin: viewer.margin };
  viewer.margin = 1.08;
  aside();
  document.body.classList.add('vitrine');
  $('vitrine').hidden = false;
  window.dispatchEvent(new Event('resize'));
  document.documentElement.requestFullscreen?.().catch(() => {});
  if (!viewer.vitrineHook) {
    viewer.vitrineHook = true;
    let last = 0;
    viewer.onFrame.push(now => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!run?.start) return;
      const t = (now - run.start) / 1000 / run.seconds;
      run.live?.(Math.min(1, t));
      if (run.own && !viewer.flight) { viewer.camera.position.sub(viewer.controls.target).applyAxisAngle(SPIN, dt * 0.2).add(viewer.controls.target); viewer.invalidate(); }
      if (t >= 1) { run.start = 0; play(run.n + 1); }
    });
  }
  // Le geste qui a lance la vitrine ne doit pas l'arreter.
  const mine = run;
  setTimeout(() => { if (run === mine) for (const type of ['pointerdown', 'keydown', 'wheel']) window.addEventListener(type, stopVitrine, { capture: true, once: true }); }, 700);
  await play(0);
}
export function stopVitrine(event) {
  if (!run) return;
  event?.stopPropagation();
  app.viewer.margin = run.margin;
  run = null;
  for (const type of ['pointerdown', 'keydown', 'wheel']) window.removeEventListener(type, stopVitrine, { capture: true });
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  document.body.classList.remove('vitrine');
  $('vitrine').hidden = true;
  stopPhysiology();
  app.viewer.shift();
  Object.assign(state.clip, { axis: 0 }); syncClip();
  window.dispatchEvent(new Event('resize'));
  reset();
}

export function bindVitrine() {
  const box = el('section', null, { id: 'vitrine', hidden: true }), words = el('div', null, { id: 'vitrine-words' });
  box.setAttribute('aria-label', 'Présentation automatique');
  words.append(el('h2', '', { id: 'vitrine-title' }), el('p', '', { id: 'vitrine-text' }));
  box.append(words, el('div', null, { id: 'vitrine-bar' }), el('p', 'Touchez l’écran pour prendre la main · BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 Japon · Z-Anatomy, CC BY-SA 4.0 · outil pédagogique, non validé médicalement', { id: 'vitrine-note' }));
  document.body.append(box);
  $('vitrine-run').onclick = () => { $('btn-look').click(); startVitrine(); };
  if (!child) addCommands(() => [{ group: 'Présentation', title: 'Mode vitrine (présentation automatique en boucle)', keywords: 'demo demonstration salon stand kiosque', run: startVitrine }]);
}
