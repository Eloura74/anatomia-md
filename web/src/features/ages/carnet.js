// Le carnet d'explorateur : une vignette par partie du corps rencontree, photographiee sur le modele 3D.
import * as THREE from 'three';
import { app, state } from '../../core/app.js';
import { el } from '../../core/dom.js';
import { refresh } from '../../body/visibility.js';
import { found, meetCard } from './enfant.js';
import { best, GAMES } from './jeux.js';
import { icon } from './icons.js';

const SIZE = 168, pictures = new Map(), VIEW = new THREE.Vector3(0.35, 0.12, 1).normalize();

// Dessine la structure seule dans un coin du canevas, puis la recopie. L'ecran est couvert par le carnet pendant ce temps.
function picture(concept) {
  const { viewer } = app, { renderer, camera, scene } = viewer, was = viewer.parts.map(p => p && [p.mesh.visible, p.mesh.material]);
  const keep = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), aspect: camera.aspect, view: camera.view && { ...camera.view }, floor: viewer.floor.visible };
  const box = new THREE.Box3();
  viewer.parts.forEach((item, i) => {
    if (!item) return;
    item.mesh.visible = concept.set.has(i);
    item.mesh.material = item.solid;
    if (item.mesh.visible) { item.solid.userData.uniforms.uSelected.value = 0; box.union(item.box); }
  });
  viewer.floor.visible = false;
  const middle = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  camera.clearViewOffset();
  camera.aspect = 1;
  const far = Math.max(size.x, size.y, size.z) * 0.5 / Math.tan(camera.fov * Math.PI / 360) * 1.12 + size.z / 2;
  camera.position.copy(middle).addScaledVector(VIEW, far);
  camera.lookAt(middle);
  camera.updateProjectionMatrix();
  const ratio = renderer.getPixelRatio(), side = SIZE / ratio;
  renderer.setViewport(0, 0, side, side);
  renderer.setScissor(0, 0, side, side);
  renderer.setScissorTest(true);
  renderer.clear();
  renderer.render(scene, camera);
  const canvas = el('canvas', null, { width: SIZE, height: SIZE });
  canvas.getContext('2d').drawImage(viewer.canvas, 0, viewer.canvas.height - SIZE, SIZE, SIZE, 0, 0, SIZE, SIZE);
  renderer.setScissorTest(false);
  camera.position.copy(keep.position);
  camera.quaternion.copy(keep.quaternion);
  camera.aspect = keep.aspect;
  if (keep.view?.enabled) camera.setViewOffset(keep.view.fullWidth, keep.view.fullHeight, keep.view.offsetX, keep.view.offsetY, keep.view.width, keep.view.height);
  camera.updateProjectionMatrix();
  viewer.floor.visible = keep.floor;
  viewer.parts.forEach((item, i) => { if (item) [item.mesh.visible, item.mesh.material] = was[i]; });
  viewer.resize();
  return canvas;
}

export function openAlbum() {
  const mine = found(), dialog = el('dialog', null, { id: 'album' }), close = el('button', 'Fermer', { className: 'go', onclick: () => dialog.close() });
  const groups = [['Mes os', 'os', 2], ['Mes muscles', 'muscles', 1], ['À l’intérieur', 'corps', 0]], waiting = [];
  dialog.setAttribute('aria-label', 'Mon carnet');
  const head = el('header');
  head.append(el('h2', 'Mon carnet d’explorateur'), close);
  const body = el('div', null, { className: 'pages' });
  for (const [title, , layer] of groups) {
    const list = app.concepts.filter(c => c.main && (l => (layer ? l === layer : l > 2))(app.meta.parts[c.els[0]].layer));
    const grid = el('ul');
    for (const c of list) {
      const known = mine[c.card.title], cell = el('button', null, { disabled: !known, onclick: () => { dialog.close(); meetCard(c.card); } });
      const frame = el('span', known ? null : '?', { className: 'photo' });
      cell.append(frame, el('b', known ? c.card.title : 'À trouver'));
      if (known) waiting.push([c, frame]);
      const row = el('li'); row.append(cell); grid.append(row);
    }
    body.append(el('h3', `${title} : ${list.filter(c => mine[c.card.title]).length} sur ${list.length}`), grid);
  }
  const stars = el('ul', null, { className: 'medals' });
  for (const { id, title } of GAMES) {
    const row = el('li', title), won = best(id);
    for (let n = 0; n < 3; n++) { const star = icon('etoile'); star.classList.toggle('won', n < won); row.append(star); }
    stars.append(row);
  }
  body.append(el('h3', 'Mes étoiles'), stars);
  dialog.append(head, body);
  document.body.append(dialog);
  dialog.addEventListener('close', () => { dialog.remove(); state.scene || refresh(); app.viewer.invalidate(); });
  dialog.showModal();
  // Une photo a la fois, pour que le carnet s'ouvre tout de suite.
  const next = () => {
    const now = waiting.shift();
    if (!now || !dialog.isConnected) return;
    const [concept, frame] = now, key = concept.en;
    if (!pictures.has(key)) pictures.set(key, picture(concept));
    const copy = el('canvas', null, { width: SIZE, height: SIZE });
    copy.getContext('2d').drawImage(pictures.get(key), 0, 0);
    frame.replaceChildren(copy);
    requestAnimationFrame(next);
  };
  requestAnimationFrame(next);
}
