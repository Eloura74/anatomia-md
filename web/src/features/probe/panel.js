// Sonde de profondeur : on touche un point du corps, et la liste dit ce qu'on traverse en s'y enfoncant
// dans l'axe du regard. C'est la geometrie de ce modele : pas un guide pour un geste.
import * as THREE from 'three';
import { app, state } from '../../core/app.js';
import { $, el } from '../../core/dom.js';
import { label } from '../../core/text.js';
import { conceptOfPart } from '../../body/concepts.js';
import { select } from '../../body/selection.js';
import { refresh } from '../../body/visibility.js';
import { leaveModes, setMode, inStudio } from '../../body/modes.js';
import { female } from '../../body/sex.js';
import { addCommands } from '../commands.js';
import { intervals, outerOnly } from './path.js';

let active = false, needle = null;

export const probing = () => active;

const cm = metres => `${(metres * 100).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} cm`;
const colorOf = i => `#${app.viewer.parts[i].solid.color.getHexString()}`;

function clearNeedle() {
  if (!needle) return;
  app.viewer.scene.remove(needle);
  needle.traverse(node => { node.geometry?.dispose(); node.material?.dispose(); });
  needle = null;
  app.viewer.invalidate();
}

function showNeedle(entry, exit) {
  clearNeedle();
  needle = new THREE.Group();
  const paint = { color: '#ffd166', depthTest: false, transparent: true };
  const out = entry.clone().addScaledVector(entry.clone().sub(exit).normalize(), 0.12);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([out, exit]), new THREE.LineBasicMaterial(paint));
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 16, 12), new THREE.MeshBasicMaterial(paint));
  dot.position.copy(entry);
  line.renderOrder = dot.renderOrder = 10;
  needle.add(line, dot);
  app.viewer.scene.add(needle);
  app.viewer.invalidate();
}

// Tous les impacts du rayon sur toutes les pieces non retirees a la main, visibles ou non.
function cast(ray) {
  const hits = [];
  app.viewer.parts.forEach((item, part) => {
    if (!item || state.hidden.has(part)) return;
    const geometry = item.mesh.geometry;
    if (!ray.intersectsBox(geometry.boundingBox)) return;
    if (!geometry.boundsTree) geometry.computeBoundsTree();
    for (const found of geometry.boundsTree.raycast(ray, THREE.DoubleSide)) {
      hits.push({ part, distance: found.distance, entering: found.face.normal.dot(ray.direction) < 0 });
    }
  });
  return hits;
}

export function probeAt(clientX, clientY) {
  const { viewer } = app, rect = viewer.canvas.getBoundingClientRect();
  const pointer = new THREE.Vector2((clientX - rect.left) / rect.width * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  viewer.raycaster.setFromCamera(pointer, viewer.camera);
  const ray = viewer.raycaster.ray.clone(), hits = cast(ray);
  let path = intervals(hits);
  app.meta.parts.forEach((p, i) => { if (p.layer === 0 && p.en === 'skin') path = outerOnly(path, i); });
  render(path);
  if (!path.length) return clearNeedle();
  const first = Math.min(...hits.map(h => h.distance)), last = Math.max(...hits.map(h => h.distance));
  showNeedle(ray.at(first, new THREE.Vector3()), ray.at(last, new THREE.Vector3()));
}

function reveal(part) {
  state.reveal = true;
  select([part], conceptOfPart(part));
}

function render(path) {
  const list = $('probe-list'), core = $('probe-core');
  list.replaceChildren();
  core.replaceChildren();
  const depth = Math.max(0.001, ...path.map(i => i.to ?? i.from));
  $('probe-status').textContent = path.length
    ? `${new Set(path.map(i => i.part)).size} structures sur ${cm(depth)}, de la surface vers la profondeur.${app.viewer.loading ? ' Le modèle charge encore : liste partielle.' : ''}`
    : 'Rien à cet endroit : touchez le corps.';
  // La carotte : chaque structure a sa place en profondeur ; les plus courtes par-dessus.
  for (const item of [...path].sort((a, b) => ((b.to ?? b.from) - b.from) - ((a.to ?? a.from) - a.from))) {
    const slice = el('button', null, { title: label(app.meta.parts[item.part]), onclick: () => reveal(item.part) });
    slice.setAttribute('aria-label', label(app.meta.parts[item.part]));
    Object.assign(slice.style, {
      left: `${item.from / depth * 100}%`, width: `${Math.max(0.6, ((item.to ?? item.from) - item.from) / depth * 100)}%`, background: colorOf(item.part),
    });
    core.append(slice);
  }
  for (const item of path) {
    const button = el('button', null, { onclick: () => reveal(item.part) });
    const dot = el('i');
    dot.style.background = colorOf(item.part);
    button.append(el('span', cm(item.from), { className: 'depth' }), dot, el('span', label(app.meta.parts[item.part]), { className: 'what' }),
      el('small', item.to === null ? '' : cm(item.to - item.from)));
    const row = el('li');
    row.append(button);
    list.append(row);
  }
  $('probe-head').hidden = !path.length;
}

export async function openProbe() {
  if (inStudio()) await setMode('body');
  leaveModes();
  active = true;
  $('probe').hidden = false;
  document.body.classList.add('probing', 'picking');
  $('btn-probe').classList.add('on');
  // La vue eclatee deplace les pieces : la sonde se lit sur le corps assemble.
  if (state.explode) { state.explode = 0; $('explode').value = 0; refresh(); }
  render([]);
  $('probe-status').textContent = 'Touchez un point du corps. La sonde s’enfonce dans l’axe de votre regard.';
}

export function closeProbe() {
  if (!active) return;
  active = false;
  $('probe').hidden = true;
  document.body.classList.remove('probing', 'picking');
  $('btn-probe').classList.remove('on');
  clearNeedle();
}

export function bindProbe() {
  $('btn-probe').onclick = () => (active ? closeProbe() : openProbe());
  $('open-probe').onclick = openProbe;
  $('probe-close').onclick = closeProbe;
  for (const id of ['btn-reset', 'mode-studio', 'btn-slices', 'open-slices', 'btn-measure', 'btn-dissect', 'btn-explode']) {
    $(id).addEventListener('click', closeProbe);
  }
  if (female) $('probe-note').textContent += ' Sur le corps féminin, la plupart des muscles et des nerfs manquent : la liste est incomplète.';
  addCommands(() => [{ group: 'Outil', title: 'Sonde de profondeur', keywords: 'traverser aiguille couches carotte', run: openProbe }]);
}
