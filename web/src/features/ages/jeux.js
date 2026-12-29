// Jeux du primaire : chercher, ranger les organes, remettre dans l'ordre, vrai ou faux. Aucun ne se perd : on reessaie.
import * as THREE from 'three';
import { app, state } from '../../core/app.js';
import { $, el } from '../../core/dom.js';
import { read, write } from '../../core/store.js';
import { refresh } from '../../body/visibility.js';
import { leaveModes } from '../../body/modes.js';
import { startPhysiology } from '../physiology/player.js';
import { hush } from '../speech.js';
import { confetti, stopWave } from './fete.js';
import { icon } from './icons.js';

const KEY = 'anatomia.jeux';
export const GAMES = [
  { id: 'chercher', title: 'Cherche et trouve', about: 'Je dis un nom, tu touches la bonne partie du corps.', picture: 'question' },
  { id: 'ranger', title: 'Range les organes', about: 'Les organes sont sortis ! Remets chacun à sa place.', picture: 'corps' },
  { id: 'ordre', title: 'Dans l’ordre', about: 'Remets les étapes du voyage dans l’ordre.', picture: 'manger' },
  { id: 'vrai', title: 'Vrai ou faux ?', about: 'Huit phrases. À toi de juger !', picture: 'jouer' },
];
export const best = id => read(KEY, {})[id] || 0;
const shuffle = list => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const starsFor = faults => (faults <= 1 ? 3 : faults <= 4 ? 2 : 1);

let shell = null, game = null;
export const playing = () => !!game;
const play = () => app.meta.levels.primaire.play;

export function leaveGame() {
  if (!game) return;
  const { stop } = game;
  game = null;
  document.body.classList.remove('gaming');
  window.dispatchEvent(new Event('resize'));
  $('kid-game').replaceChildren();
  $('kid-game').hidden = true;
  stop?.();
}
function begin(id, stop) {
  stopWave();
  leaveModes();
  leaveGame();
  game = { id, faults: 0, stop };
  document.body.classList.add('gaming');
  window.dispatchEvent(new Event('resize'));
  $('kid-game').hidden = false;
  return game;
}
const quit = () => { leaveGame(); shell.enter(); };
function finish(text) {
  const { id, faults } = game, won = starsFor(faults), all = read(KEY, {});
  all[id] = Math.max(all[id] || 0, won);
  write(KEY, all);
  const row = el('div', null, { className: 'stars' });
  for (let n = 0; n < 3; n++) { const star = icon('etoile'); star.classList.toggle('won', n < won); row.append(star); }
  $('kid-game').replaceChildren(row, el('button', 'Rejouer', { className: 'go', onclick: () => START[id]() }), el('button', 'Autre jeu', { onclick: () => { quit(); openGames(); } }));
  if (won > 1) confetti();
  $('osselet').classList.add('joy'); setTimeout(() => $('osselet')?.classList.remove('joy'), 1800);
  shell.bubble({ title: won === 3 ? 'Bravo !' : won === 2 ? 'Bien joué !' : 'Tu as réussi !', text, back: quit });
}
const head = text => el('p', text, { className: 'step' });

export function openGames() {
  const dialog = el('dialog', null, { id: 'games' }), top = el('header'), list = el('ul');
  dialog.setAttribute('aria-label', 'Jouer');
  top.append(el('h2', 'À quoi veux-tu jouer ?'), el('button', 'Fermer', { onclick: () => dialog.close() }));
  for (const { id, title, about, picture } of GAMES) {
    const b = el('button', null, { onclick: () => { dialog.close(); START[id](); } }), words = el('span'), won = el('span', null, { className: 'stars small' });
    b.dataset.game = id;
    for (let n = 0; n < 3; n++) { const star = icon('etoile'); star.classList.toggle('won', n < best(id)); won.append(star); }
    words.append(el('b', title), el('small', about));
    b.append(icon(picture), words, won);
    const row = el('li'); row.append(b); list.append(row);
  }
  dialog.append(top, list);
  if (app.meta.paths.length) {
    const more = el('div', null, { className: 'missions' });
    more.append(...[...$('home-paths-list').children].map((source, n) => el('button', app.meta.paths[n].title, { onclick: () => { dialog.close(); leaveGame(); source.click(); } })));
    dialog.append(el('h3', 'Missions racontées'), more);
  }
  dialog.append(el('button', 'Les dix questions du jour', { id: 'kid-daily', className: 'go', onclick: () => { dialog.close(); leaveGame(); $('btn-seance').click(); } }));
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
}

// ---- Cherche et trouve
const NEAR = [[0.1, 'Tu brûles !'], [0.28, 'Tu chauffes !'], [Infinity, 'C’est froid…']];
export const heat = metres => NEAR.find(([d]) => metres < d)[1];
const TARGETS = ['heart', 'lung', 'liver', 'stomach', 'skull', 'femur', 'rib cage', 'patella', 'humerus', 'mandible', 'biceps brachii', 'quadriceps femoris', 'deltoid', 'triceps surae', 'brain', 'colon', 'vertebral column', 'gluteus maximus'];
function startSearch() {
  const now = begin('chercher'), list = shuffle(TARGETS).slice(0, 6).map(name => app.concepts.find(c => c.main && c.card.names[0] === name)).filter(Boolean);
  let n = -1, misses = 0;
  const ask = () => {
    n++; misses = 0;
    if (n >= list.length) return finish('Tu as trouvé toutes les parties du corps.');
    const target = list[n], { layer } = app.meta.parts[target.els[0]];
    shell.show(layer === 2 ? 'os' : layer === 1 ? 'muscles' : layer === 5 ? 'cerveau' : /heart/.test(target.en) ? 'coeur' : /lung/.test(target.en) ? 'respirer' : 'manger');
    $('kid-game').replaceChildren(head(`${n + 1} sur ${list.length}`), el('button', 'Arrêter', { onclick: quit }));
    shell.bubble({ title: 'Cherche…', text: `${target.card.title} !`, say: [target.card.title] });
  };
  now.pick = hit => {
    const target = list[n];
    if (!target || now.wait) return;
    const box = new THREE.Box3();
    for (const i of target.els) if (app.viewer.parts[i]) box.union(app.viewer.parts[i].box);
    if (target.set.has(hit.index)) {
      now.wait = true;
      state.selection = new Set(target.els); refresh();
      shell.bubble({ title: 'Oui !', text: target.card.role });
      $('kid-game').replaceChildren(head(`${n + 1} sur ${list.length}`), el('button', n + 1 < list.length ? 'Suivant' : 'Terminer', { className: 'go', onclick: () => { now.wait = false; ask(); } }));
      return;
    }
    now.faults++; misses++;
    // Trois essais, puis on montre : personne ne reste bloque.
    if (misses >= 3) { state.selection = new Set(target.els); state.context = true; refresh(); }
    shell.bubble({ title: heat(box.distanceToPoint(hit.point)), text: misses >= 3 ? `Regarde, je l’allume. Touche-le : ${target.card.title}.` : `On cherche : ${target.card.title}.`, quiet: true });
  };
  ask();
}

// ---- Range les organes : on les fait glisser jusqu'a leur place
export const HOME = 0.085; // metres : distance a laquelle un organe se range tout seul
function startPuzzle() {
  const { viewer, meta } = app, canvas = viewer.canvas;
  const now = begin('ranger', () => {
    for (const [type, fn] of events) canvas.removeEventListener(type, fn, true);
    viewer.controls.enabled = true;
    for (const p of pieces) for (const i of p.els) viewer.parts[i].goal.set(0, 0, 0);
    canvas.style.cursor = '';
  });
  const nameOf = en => app.concepts.find(c => c.en === en) || app.concepts.find(c => c.en === `right ${en}`);
  const pieces = play().puzzle.map(p => {
    const els = nameOf(p.en).els.filter(i => viewer.parts[i]), box = new THREE.Box3();
    for (const i of els) box.union(viewer.parts[i].box);
    return { ...p, els, center: box.getCenter(new THREE.Vector3()), size: box.getSize(new THREE.Vector3()), at: new THREE.Vector3(), home: false };
  });
  const all = new Set(pieces.flatMap(p => p.els));
  state.layers = [2, 2, 1, 2, 2, 0, 0, 2];
  state.hidden = new Set(); state.selection = new Set(); state.context = false;
  state.isolated = new Set([...all, ...meta.parts.flatMap((p, i) => (p.layer === 2 ? [i] : []))]);
  refresh();
  const upright = window.innerHeight > window.innerWidth, side = upright ? 0.3 : 0.5;
  // Une colonne de chaque cote du squelette, dans le desordre.
  shuffle(pieces).forEach((p, n) => {
    const row = Math.floor(n / 2), x = n % 2 ? side : -side;
    p.table = new THREE.Vector3(x, 1.55 - row * 0.24, 0.12);
    p.at.copy(p.table).sub(p.center);
  });
  const place = (p, instant) => { for (const i of p.els) { const item = viewer.parts[i]; item.goal.copy(p.at); if (instant) { item.offset.copy(p.at); item.mesh.position.copy(p.at); } } viewer.invalidate(); };
  pieces.forEach(p => place(p));
  viewer.flyTo(new THREE.Box3(new THREE.Vector3(-side - 0.12, 0.72, -0.1), new THREE.Vector3(side + 0.12, 1.76, 0.2)), new THREE.Vector3(0, 0, 1));
  const left = () => pieces.filter(p => !p.home), status = () => $('kid-game').replaceChildren(head(`${pieces.length - left().length} sur ${pieces.length} rangés`), el('button', 'Aide-moi', { onclick: help }), el('button', 'Arrêter', { onclick: quit }));
  const help = () => { const p = left()[0]; if (!p) return; now.faults++; settle(p); };
  function settle(p) {
    p.home = true; p.at.set(0, 0, 0); place(p);
    status();
    if (left().length) shell.bubble({ title: 'Bien rangé !', text: p.hint });
    else finish('Tous les organes sont à leur place. Le corps peut fonctionner !');
  }
  let held = null;
  const plane = new THREE.Plane(), ray = new THREE.Raycaster(), point = new THREE.Vector3(), grip = new THREE.Vector3();
  const aim = e => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), viewer.camera);
    return ray.ray.intersectPlane(plane, point);
  };
  const events = [
    ['pointerdown', e => {
      // Le doigt est moins precis que le clic : on prend l'organe non range le plus proche a l'ecran.
      const r = canvas.getBoundingClientRect();
      const spots = left().map(p => { const s = viewer.project(p.center.clone().add(p.at)), edge = viewer.project(p.center.clone().add(p.at).add(new THREE.Vector3(Math.max(p.size.x, p.size.y) / 2, 0, 0))); return { p, d: Math.hypot(s.x + r.left - e.clientX, s.y + r.top - e.clientY), reach: Math.max(44, Math.abs(edge.x - s.x)) }; }).filter(s => s.d < s.reach).sort((a, b) => a.d - b.d);
      if (!spots.length) return;
      held = spots[0].p;
      viewer.flight = null;
      viewer.controls.enabled = false;
      const where = held.center.clone().add(held.at);
      plane.setFromNormalAndCoplanarPoint(viewer.camera.getWorldDirection(new THREE.Vector3()).negate(), where);
      grip.copy(aim(e) || where).sub(held.at);
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = 'grabbing';
      shell.bubble({ title: held.name[0].toUpperCase() + held.name.slice(1), text: held.hint });
    }],
    ['pointermove', e => { if (!held || !aim(e)) return; held.at.copy(point).sub(grip); place(held, true); }],
    ['pointerup', () => {
      if (!held) return;
      const p = held;
      held = null;
      viewer.controls.enabled = true;
      canvas.style.cursor = '';
      // Seule compte la position vue de face : l'enfant ne regle pas la profondeur.
      if (Math.hypot(p.at.x, p.at.y) < HOME) return settle(p);
      now.faults++;
      p.at.copy(p.table).sub(p.center); place(p);
      shell.bubble({ title: 'Pas encore !', text: p.hint, quiet: true });
    }],
  ];
  for (const [type, fn] of events) canvas.addEventListener(type, fn, true);
  now.pieces = pieces;
  now.pick = () => {};
  status();
  shell.bubble({ title: 'Range les organes', text: 'Prends un organe et fais-le glisser à sa place dans le squelette.' });
}

// ---- Dans l'ordre
let lastOrder = -1;
function startOrder() {
  const now = begin('ordre'), { orders } = play();
  lastOrder = (lastOrder + 1) % orders.length;
  const { title, ask, steps, animation } = orders[lastOrder], list = el('ol'), done = [];
  now.pick = () => {};
  for (const step of shuffle(steps)) {
    const b = el('button', step, { onclick: () => {
      if (step !== steps[done.length]) { now.faults++; b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); return; }
      done.push(step);
      b.disabled = true; b.classList.add('yes'); b.prepend(el('i', String(done.length)));
      if (done.length === steps.length) { finish(`${steps.map((s, i) => (i ? s.replace(/^./, c => c.toLowerCase()) : s)).join(', puis ')}.`); $('kid-game').append(el('button', 'Voir l’animation', { onclick: () => { hush(); leaveGame(); startPhysiology(animation); } })); }
    } });
    const row = el('li'); row.append(b); list.append(row);
  }
  $('kid-game').replaceChildren(list, el('button', 'Arrêter', { onclick: quit }));
  shell.bubble({ title, text: ask });
}

// ---- Vrai ou faux
function startTrue() {
  const now = begin('vrai'), list = shuffle(play().facts).slice(0, 8);
  let n = -1;
  now.pick = () => {};
  const ask = () => {
    n++;
    if (n >= list.length) return finish(`${list.length - now.faults} bonnes réponses sur ${list.length}.`);
    const fact = list[n], reply = value => {
      const right = value === fact.right;
      if (!right) now.faults++;
      $('kid-game').replaceChildren(head(`${n + 1} sur ${list.length}`), el('button', n + 1 < list.length ? 'Suivant' : 'Terminer', { className: 'go', onclick: ask }));
      shell.bubble({ title: right ? 'Oui !' : `Non, c’est ${fact.right ? 'vrai' : 'faux'}.`, text: fact.why, say: [fact.why] });
    };
    $('kid-game').replaceChildren(head(`${n + 1} sur ${list.length}`), el('button', 'Vrai', { className: 'true', onclick: () => reply(true) }), el('button', 'Faux', { className: 'false', onclick: () => reply(false) }), el('button', 'Arrêter', { onclick: quit }));
    shell.bubble({ title: 'Vrai ou faux ?', text: fact.text, say: [fact.text] });
  };
  ask();
}
const START = { chercher: startSearch, ranger: startPuzzle, ordre: startOrder, vrai: startTrue };
export const startGame = id => START[id]();
export const gameState = () => game;

// Un clic sur le modele pendant un jeu ne choisit pas de structure.
export function gamePick(hit) { if (!game) return false; if (hit) game.pick?.(hit); return true; }

export function bindGames(tools) {
  shell = tools;
  document.getElementById('kid').append(el('div', null, { id: 'kid-game', hidden: true }));
}
