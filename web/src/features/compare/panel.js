// Comparaison homme / femme : le corps deja charge dans une moitie de l'ecran, l'autre corps dans la seconde.
// Une seule camera pour les deux : memes angle, distance et decalage. L'echelle est donc la meme des deux cotes.
import * as THREE from 'three';
import { app, state, initialState, original } from '../../core/app.js';
import { $, el } from '../../core/dom.js';
import { toast } from '../../core/toast.js';
import { female, switchBody } from '../../body/sex.js';
import { closePopovers, leaveModes, onLeave, setMode } from '../../body/modes.js';
import { refresh } from '../../body/visibility.js';
import { showSheet } from '../../body/selection.js';
import { readBinary, readJson } from '../../data/loader.js';
import { Viewer } from '../../engine/viewer.js';
import { narrate, hush, soundOn, canSpeak } from '../speech.js';
import { addCommands } from '../commands.js';
import { TOPICS } from './topics.js';

const OTHER = female ? { sex: 'm', atlas: 'atlas', layer: n => `layer${n}` } : { sex: 'f', atlas: 'atlas_f', layer: n => `f_layer${n}` };
const MINE = female ? 'f' : 'm';
let other = null, on = null, lead = 'mine', turn = 0;
const loaded = new Map();
const texts = () => app.meta.comparison;

function sides() {
  return { mine: { viewer: app.viewer, parts: original(app.meta.parts), sex: MINE }, other: other && { viewer: other.viewer, parts: original(other.meta.parts), sex: OTHER.sex } };
}

async function openOther() {
  if (other) return;
  const meta = await readJson(OTHER.atlas), viewer = new Viewer($('compare-view'), { ...meta, sex: OTHER.sex });
  viewer.margin = app.viewer.margin;
  const prefs = app.prefs.get();
  viewer.setStage(prefs.stage);
  viewer.setQuality(prefs.quality);
  other = { meta, viewer };
  viewer.start();
  viewer.cruise = () => { if (on?.home && lead === 'mine') follow(app.viewer, viewer, 'other'); };
  app.viewer.compareHook ||= app.viewer.onFrame.push(() => { if (on?.home && lead === 'other') follow(other.viewer, app.viewer, 'mine'); });
  for (const [name, one] of [['mine', app.viewer], ['other', viewer]]) {
    for (const event of ['pointerdown', 'wheel']) one.canvas.addEventListener(event, () => { lead = name; }, { passive: true, capture: true });
  }
  bindNames('other', viewer, meta.parts);
}
const load = layer => { if (!loaded.has(layer)) loaded.set(layer, readBinary(OTHER.layer(layer)).then(bytes => other.viewer.addLayer(layer, bytes))); return loaded.get(layer); };

// La vue qui suit : meme ecart que la vue menee, reporte autour de son propre centre.
function follow(from, to, name) {
  const home = on.home, target = home[name].clone().add(from.controls.target).sub(home[name === 'other' ? 'mine' : 'other']);
  const position = target.clone().add(from.camera.position).sub(from.controls.target);
  if (to.camera.position.distanceToSquared(position) < 1e-12 && to.controls.target.distanceToSquared(target) < 1e-12) return;
  to.flight = null;
  to.controls.target.copy(target);
  to.camera.position.copy(position);
  if (name === 'mine') to.controls.update();
  to.invalidate();
}

const boxOf = ({ viewer, parts, sex }, test) => viewer.parts.reduce((box, item, i) => (item && test[sex](parts[i]) ? box.union(item.box) : box), new THREE.Box3());

function names(which, i) {
  on.picked[which] = i;
  const { mine, other: second } = sides(), side = which === 'mine' ? mine : second;
  $(which === 'mine' ? 'compare-name-mine' : 'compare-name-other').textContent = i == null ? '' : side.parts[i].fr || side.parts[i].en;
  paint();
}
function bindNames(which, viewer) {
  let down = null;
  viewer.canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  viewer.canvas.addEventListener('pointerup', e => {
    if (!on || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    names(which, viewer.pick(e.clientX, e.clientY)?.index ?? null);
  });
}

function stateOf({ parts, sex }, which) {
  const { main, ghost } = TOPICS[on.topic];
  return i => { const part = parts[i], full = main[sex](part); return { shown: full || ghost[sex](part), ghost: !full, selected: on.picked[which] === i }; };
}
function paint() {
  const { mine, other: second } = sides();
  state.scene = stateOf(mine, 'mine');
  refresh();
  second.viewer.setStyle(app.viewer.style);
  second.viewer.apply(stateOf(second, 'other'));
}

async function show(topic) {
  const mine = ++turn, spec = TOPICS[topic], text = texts().phases.find(p => p.id === topic);
  on.topic = topic;
  on.picked = {};
  for (const button of $('compare-topics').children) button.setAttribute('aria-pressed', String(button.dataset.topic === topic));
  $('compare-title').textContent = text.title;
  $('compare-text').textContent = text.text;
  $('compare-source').textContent = `${text.source} · non relu · l’enveloppe féminine est dessinée`;
  $('compare-name-mine').textContent = '';
  $('compare-name-other').textContent = 'Chargement…';
  hush();
  await Promise.all(spec.layers.map(load));
  if (!on || mine !== turn) return;
  $('compare-name-other').textContent = '';
  paint();
  const both = sides(), focus = spec.focus || (spec.measure?.of ?? spec.main), a = boxOf(both.mine, focus), b = boxOf(both.other, focus);
  on.home = { mine: a.getCenter(new THREE.Vector3()), other: b.getCenter(new THREE.Vector3()) };
  // Un seul cadre, assez grand pour le plus grand des deux corps : l'echelle reste commune.
  const size = a.getSize(new THREE.Vector3()).max(b.getSize(new THREE.Vector3()));
  lead = 'mine';
  app.viewer.flyTo(new THREE.Box3().setFromCenterAndSize(on.home.mine, size), new THREE.Vector3(...spec.view));
  const { measure } = spec, line = measure && [both.mine, both.other].map(side => { const s = boxOf(side, measure.of || spec.main).getSize(new THREE.Vector3())[measure.axis]; return `${side.sex === 'f' ? 'femme' : 'homme'} ${Math.round(s * 100)} cm`; });
  $('compare-measure').hidden = !line;
  $('compare-measure').textContent = line ? `${measure.text} sur ces deux modèles : ${line.sort().reverse().join(', ')}.` : '';
  if (soundOn() && canSpeak()) narrate([{ text: text.text, node: $('compare-text') }]);
}

export async function startCompare(topic = 'ensemble') {
  if (app.viewer.loading) return toast('Le corps finit de se charger.');
  if (!TOPICS[topic]) topic = 'ensemble';
  await setMode('body');
  leaveModes();
  closePopovers();
  showSheet(null);
  Object.assign(state, initialState());
  on = { topic, picked: {}, home: null };
  document.body.classList.add('comparing');
  $('compare').hidden = false;
  $('compare-view').hidden = false;
  try { await openOther(); } catch (error) { console.error(error); stopCompare(); return toast('L’autre corps n’a pas pu être chargé.'); }
  if (!on) return;
  for (const { viewer } of Object.values(sides())) viewer.resize();
  await show(topic);
}

export function stopCompare() {
  if (!on) return;
  on = null;
  turn++;
  hush();
  document.body.classList.remove('comparing');
  $('compare').hidden = true;
  $('compare-view').hidden = true;
  state.scene = null;
  // La seconde vue reste chargee mais ne dessine plus rien.
  other?.viewer.setStyle('classic');
  other?.viewer.apply(() => ({ shown: false, ghost: false, selected: false }));
  app.viewer.resize();
  refresh();
  app.viewer.flyTo(app.viewer.visibleBox(), new THREE.Vector3(0.16, 0.04, 1));
}
export const compareState = () => (on ? { topic: on.topic, other: other?.viewer, lead } : null);

export function bindCompare() {
  $('compare-topics').replaceChildren(...texts().phases.map(phase => {
    const button = el('button', phase.title, { onclick: () => show(phase.id) });
    button.dataset.topic = phase.id;
    return button;
  }));
  document.body.classList.toggle('compare-swap', female);
  $('compare-label-mine').textContent = female ? 'Femme' : 'Homme';
  $('compare-label-other').textContent = female ? 'Homme' : 'Femme';
  $('btn-compare').onclick = () => startCompare();
  $('compare-quit').onclick = stopCompare;
  $('compare-switch').textContent = female ? 'Explorer l’homme' : 'Explorer la femme';
  $('compare-switch').onclick = () => switchBody(!female);
  for (const button of $('compare-views').children) button.onclick = () => {
    const from = { front: [0, 0, 1], back: [0, 0, -1], left: [1, 0, 0], top: [0, 1, 0.001] }[button.dataset.from], { viewer } = app, far = viewer.camera.position.distanceTo(viewer.controls.target);
    lead = 'mine';
    viewer.flyToPose(on.home.mine.clone().addScaledVector(new THREE.Vector3(...from), far).toArray(), on.home.mine.toArray());
  };
  bindNames('mine', app.viewer);
  window.addEventListener('resize', () => { if (on) other?.viewer.resize(); });
  onLeave(stopCompare);
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && on) { e.preventDefault(); stopCompare(); } }, true);
  addCommands(() => texts().phases.map(phase => ({ group: 'Comparer', title: `Homme et femme : ${phase.title}`, keywords: 'comparaison sexe différence', run: () => startCompare(phase.id) })));
}
