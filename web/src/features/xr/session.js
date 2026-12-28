// Realite virtuelle et augmentee (WebXR) : le corps ou l'organe affiche, pose dans la piece.
import * as THREE from 'three';
import { app, state, PRESETS } from '../../core/app.js';
import { $ } from '../../core/dom.js';
import { toast } from '../../core/toast.js';
import { label } from '../../core/text.js';
import { conceptOfPart } from '../../body/concepts.js';
import { select } from '../../body/selection.js';
import { refresh } from '../../body/visibility.js';
import { preset } from '../../body/systems.js';
import { inStudio } from '../../body/modes.js';
import { addCommands } from '../commands.js';
import { activeViewer } from '../render-mode.js';
import { thin } from '../../engine/lod.js';
import { rigFor, inRoom, startPose, clampSize } from './placement.js';
import { createPanel, createTag } from './panel3d.js';

const MODES = { vr: 'immersive-vr', ar: 'immersive-ar' };
const UP = new THREE.Vector3(0, 1, 0);
let current = null;

export const xrSession = () => current;

async function supported(mode) {
  try { return !!await navigator.xr?.isSessionSupported(MODES[mode]); } catch { return false; }
}

// ---- Ce que la session montre : le corps entier ou l'organe de l'atelier.
function subject() {
  if (inStudio()) {
    const { studio } = app;
    return {
      kind: 'organ',
      title: () => studio.organ.fr,
      name: i => studio.nameOfPart(i),
      pick: i => studio.pick(i),
      clear: () => { if (studio.state.selection.size) studio.pick(null); },
      chosen: () => studio.state.selection,
      next: () => $('s-shell').hidden || $('s-shell').click(),
      nextText: () => ($('s-shell').hidden ? 'Pas de parois à changer' : 'Parois : changer'),
      only: () => $('picked-only').click(),
      all: () => $('s-reset').click(),
    };
  }
  let view = 0;
  return {
    kind: 'body',
    title: () => 'Anatomia MD',
    name: i => label(conceptOfPart(i)),
    pick: i => select([i], conceptOfPart(i)),
    clear: () => select([], null),
    chosen: () => state.selection,
    next: () => preset(PRESETS[view = (view + 1) % PRESETS.length]),
    nextText: () => `Vue suivante : ${PRESETS[(view + 1) % PRESETS.length].name}`,
    only: () => { if (state.selection.size) { state.isolated = new Set(state.selection); refresh(); } },
    all: () => { state.isolated = null; state.hidden.clear(); select([], null); },
  };
}

export async function startXR(mode) {
  if (current) return;
  const viewer = activeViewer();
  if (viewer.loading) return toast('Attendez la fin du chargement.');
  const ar = mode === 'ar';
  const overlay = $('xr-overlay');
  let session;
  try {
    session = await navigator.xr.requestSession(MODES[mode], {
      requiredFeatures: ['local-floor'],
      optionalFeatures: ar ? ['hit-test', 'dom-overlay', 'hand-tracking'] : ['hand-tracking'],
      ...(ar && { domOverlay: { root: overlay } }),
    });
  } catch (error) {
    return toast(`La session n'a pas pu démarrer (${error.name}).`);
  }
  try {
    await run(session, viewer, ar, overlay);
  } catch (error) {
    console.error(error);
    session.end().catch(() => {});
    toast('Ce casque ou ce téléphone n’a pas pu afficher la scène.');
  }
}

async function run(session, viewer, ar, overlay) {
  const { renderer, scene, camera, raycaster } = viewer;
  const what = subject();
  const box = viewer.visibleBox();
  const start = startPose(what.kind, ar, { min: box.min.toArray(), max: box.max.toArray() });
  const place = { ...start };
  const saved = {
    position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov, near: camera.near, far: camera.far,
    background: scene.background, floor: viewer.floor.visible,
  };

  const rig = new THREE.Group();
  const tag = createTag();
  const reticle = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.065, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#55d6c2', toneMapped: false }));
  reticle.visible = false;
  let found = null, source = null, ended = false;

  const apply = () => {
    const r = rigFor(place);
    rig.position.fromArray(r.position);
    rig.quaternion.setFromAxisAngle(UP, r.yaw);
    rig.scale.setScalar(r.scale);
    rig.updateMatrixWorld(true);
  };
  const reset = () => { Object.assign(place, start); apply(); };
  const resize = factor => { place.size = clampSize(place.size * factor, start.size); apply(); };
  // Le corps passe de la maquette posee a hauteur de table au corps debout sur le sol, et inversement.
  const isLife = () => Math.abs(place.size - 1) < 0.01;
  const lifeSize = () => {
    const life = isLife();
    place.size = life ? 0.6 / (box.max.y - box.min.y) : 1;
    place.anchor = life ? [place.anchor[0], 0.8, -0.9] : [place.anchor[0], 0, -1.6];
    apply();
  };
  const buttons = [
    { text: what.nextText, run: what.next },
    { text: 'Isoler la sélection', run: what.only },
    { text: 'Tout afficher', run: what.all },
    ...(what.kind === 'body' ? [{ text: () => (isLife() ? 'Maquette' : 'Grandeur nature'), run: lifeSize }] : []),
    { text: 'Plus grand', run: () => resize(1.25) },
    { text: 'Plus petit', run: () => resize(0.8) },
    { text: 'Remettre en place', run: reset },
    ...(ar ? [{ text: 'Poser sur la surface visée', run: () => { if (found) { place.anchor = found.slice(); apply(); } } }] : []),
    { text: 'Quitter', run: () => session.end() },
  ];

  const announce = () => {
    const [first] = what.chosen();
    const name = first === undefined ? '' : what.name(first);
    $('xr-name').textContent = name || what.title();
    panel?.title(name || what.title());
  };

  // Rayon d'une manette, d'une main ou d'un toucher sur l'ecran.
  const aimFrom = controller => {
    controller.updateMatrixWorld(true);
    raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
    raycaster.ray.direction.set(0, 0, -1).transformDirection(controller.matrixWorld);
  };
  const press = controller => {
    aimFrom(controller);
    const onPanel = panel?.aim(raycaster);
    if (onPanel) { if (onPanel.row >= 0) panel.press(onPanel.row); return announce(); }
    const hit = viewer.firstHit();
    if (hit) {
      what.pick(hit.index);
      // L'etiquette est posee pres du point vise, ramenee vers l'observateur.
      const room = inRoom(hit.point.toArray(), rigFor(place));
      tag.mesh.position.set(room[0] * 0.92, room[1] + 0.05, room[2] * 0.92);
      tag.show(what.name(hit.index));
    } else {
      what.clear();
      tag.show('');
    }
    announce();
  };

  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  await renderer.xr.setSession(session);

  // Le DOM superpose (telephone) remplace le panneau dessine dans la scene (casque).
  const onScreen = ar && !!session.domOverlayState;
  const panel = onScreen ? null : createPanel(buttons);
  if (panel) {
    panel.mesh.position.set(-0.55, 1.2, -0.8);
    panel.mesh.rotation.y = 0.55;
    rig.add(panel.mesh);
  }
  if (onScreen) {
    overlay.hidden = false;
    $('xr-actions').replaceChildren(...buttons.map(b => {
      const button = document.createElement('button');
      const write = () => { button.textContent = typeof b.text === 'function' ? b.text() : b.text; };
      write();
      button.onclick = () => { b.run(); write(); announce(); };
      return button;
    }));
  }

  const hands = [0, 1].map(i => {
    const controller = renderer.xr.getController(i);
    const ray = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1.5)]),
      new THREE.LineBasicMaterial({ color: '#55d6c2', toneMapped: false }));
    controller.add(ray);
    const hand = { controller, ray, held: false, data: null, last: new THREE.Vector3() };
    hand.on = {
      connected: e => { hand.data = e.data; ray.visible = e.data.targetRayMode === 'tracked-pointer'; },
      disconnected: () => { hand.data = null; hand.held = false; },
      select: () => press(controller),
      squeezestart: () => { hand.held = true; hand.last.copy(controller.position); },
      squeezeend: () => { hand.held = false; hands.forEach(h => h.last.copy(h.controller.position)); },
    };
    for (const [name, listener] of Object.entries(hand.on)) controller.addEventListener(name, listener);
    rig.add(controller);
    return hand;
  });

  // Une main qui serre deplace le modele ; deux mains l'agrandissent et le tournent.
  function grab() {
    const held = hands.filter(h => h.held);
    if (held.length === 2) {
      const [a, b] = held;
      const before = b.last.clone().sub(a.last), now = b.controller.position.clone().sub(a.controller.position);
      if (before.length() > 0.05) {
        place.size = clampSize(place.size * now.length() / before.length(), start.size);
        place.yaw += Math.atan2(before.z, before.x) - Math.atan2(now.z, now.x);
        apply();
      }
    } else if (held.length === 1) {
      const move = held[0].controller.position.clone().sub(held[0].last);
      place.anchor = place.anchor.map((v, i) => v + move.getComponent(i) * 1.5);
      apply();
    }
    for (const h of held) h.last.copy(h.controller.position);
  }

  // Manettes : manche gauche-droite pour tourner, haut-bas pour la taille.
  function sticks(seconds) {
    for (const h of hands) {
      const axes = h.data?.gamepad?.axes;
      if (!axes) continue;
      const x = axes[2] ?? 0, y = axes[3] ?? 0;
      if (Math.abs(x) > 0.3) { place.yaw -= x * seconds * 1.8; apply(); }
      if (Math.abs(y) > 0.3) resize(Math.exp(-y * seconds));
    }
  }

  rig.add(camera, tag.mesh, reticle);
  scene.add(rig);
  camera.near = 0.02;
  camera.far = 60;
  apply();
  if (ar) {
    scene.background = null;
    viewer.floor.visible = false;
  } else {
    scene.background = saved.background || new THREE.Color(viewer.stage.stops[1]);
  }
  if (ar && session.enabledFeatures?.includes('hit-test') !== false) {
    session.requestReferenceSpace('viewer')
      .then(space => session.requestHitTestSource?.({ space }))
      .then(value => { if (ended) value?.cancel(); else source = value; })
      .catch(() => { /* pas de detection de surface sur cet appareil */ });
  }
  $('prefs').hidden = true;
  $('btn-look').classList.remove('on');
  announce();

  let previous = 0;
  renderer.setAnimationLoop((now, frame) => {
    const seconds = Math.min(0.05, (now - previous) / 1000 || 0);
    previous = now;
    grab();
    sticks(seconds);
    if (source && frame) {
      const space = renderer.xr.getReferenceSpace();
      const pose = frame.getHitTestResults(source)[0]?.getPose(space);
      reticle.visible = !!pose;
      found = pose ? [pose.transform.position.x, pose.transform.position.y, pose.transform.position.z] : null;
      if (found) reticle.position.fromArray(found);
    }
    if (panel) {
      let row = -1;
      for (const h of hands) {
        if (!h.data) continue;
        aimFrom(h.controller);
        row = Math.max(row, panel.aim(raycaster)?.row ?? -1);
      }
      panel.hover(row);
    }
    const head = renderer.xr.getCamera();
    for (const mesh of [tag.mesh, panel?.mesh]) {
      // L'etiquette et le panneau restent tournes vers l'observateur.
      if (mesh?.visible) mesh.lookAt(head.getWorldPosition(new THREE.Vector3()));
    }
    viewer.tick(now);
    // Un casque montre environ 20 pixels par degre : l'ecart admis est calcule pour une image de 2000 points de haut.
    const restore = thin(viewer, 2000, 0.7);
    renderer.render(scene, camera);
    restore();
  });

  const finish = () => {
    ended = true;
    renderer.setAnimationLoop(null);
    source?.cancel();
    for (const h of hands) {
      for (const [name, listener] of Object.entries(h.on)) h.controller.removeEventListener(name, listener);
      h.controller.remove(h.ray);
      rig.remove(h.controller);
    }
    scene.remove(rig);
    scene.add(camera);
    camera.position.copy(saved.position);
    camera.quaternion.copy(saved.quaternion);
    camera.scale.setScalar(1);
    Object.assign(camera, { fov: saved.fov, near: saved.near, far: saved.far, zoom: 1 });
    scene.background = saved.background;
    viewer.floor.visible = saved.floor;
    renderer.xr.enabled = false;
    overlay.hidden = true;
    current = null;
    viewer.resize();
  };
  session.addEventListener('end', finish, { once: true });
  current = { session, viewer, rig, place, hands, panel, tag };
}

export async function bindXR() {
  // Un toucher sur les boutons superposes ne doit pas aussi designer une structure derriere eux.
  $('xr-overlay').addEventListener('beforexrselect', e => { if (e.target.closest('button')) e.preventDefault(); });
  const found = { vr: await supported('vr'), ar: await supported('ar') };
  for (const mode of ['vr', 'ar']) {
    const button = $(`xr-${mode}`);
    button.hidden = !found[mode];
    button.onclick = () => startXR(mode);
  }
  $('xr-row').hidden = !(found.vr || found.ar);
  addCommands(() => [
    ...(found.vr ? [{ group: 'Réglage', title: 'Réalité virtuelle', keywords: 'vr casque immersion', run: () => startXR('vr') }] : []),
    ...(found.ar ? [{ group: 'Réglage', title: 'Réalité augmentée', keywords: 'ar caméra piece poser', run: () => startXR('ar') }] : []),
  ]);
}
