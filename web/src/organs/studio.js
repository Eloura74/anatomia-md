// Atelier d'organes : un organe a la fois, en pleine finesse (Human Reference Atlas, CC BY 4.0).
import * as THREE from 'three';
import { anatomyCard, anatomyNodes } from '../body/fiche.js';
import { muscleBlock, muscleNamed } from '../body/muscle.js';
import { studioCredit } from '../body/sex.js';
import { CREDIT, organCard, school } from '../core/level.js';
import { $, el, isSmall } from '../core/dom.js';
import { fold, french, label as nameOf, names } from '../core/text.js';
import { spread } from '../engine/layout.js';
import { drawLabels as placeLabels } from '../engine/labels.js';
import { StudioViewer } from './viewer.js';
import { BRAIN, tint } from './tints.js';

const DIRECTIONS = { main: [0, 0.05, 1], pied: [-0.9, 0.55, 0.7], epaule: [-0.55, 0.12, 1], hanche: [-0.75, 0.1, -0.8], gorge: [1, 0.1, 0.55], tete: [0.75, 0.2, 1], colonne: [0.9, 0.08, 0.5], cerveau: [1, 0.22, 0.62], genou: [0.45, 0.12, 1], rachis: [0.85, 0.1, 0.55], oeil: [0.45, 0.25, 1], reins: [0, 0.06, 1], pelvis: [0.6, 0.18, 1] };
const directionOf = id => new THREE.Vector3(...(DIRECTIONS[id] || [0.22, 0.12, 1]));

// Fiche de chaque atelier dans content/lexique/fiches_fr.txt.
export const CARD_KEYS = { coeur: 'heart', cerveau: 'brain', reins: 'kidney', foie: 'liver', poumons: 'lung', oeil: 'eyeball', pelvis: 'urinary bladder', digestif: 'small intestine', rate: 'spleen',
      uterus: 'female uterus', sein: 'female breast', placenta: 'female placenta', bassin: 'female pelvis' };

// Ateliers sans fiche dans fiches_fr.txt : la fiche d'anatomie qui les presente.
export const OVERVIEW = { oeil: 'eyeball', genou: 'knee', rachis: 'vertebra', rate: 'spleen', main: 'ligaments of wrist and hand', pied: 'ligaments of ankle and foot', epaule: 'ligaments and capsule of shoulder', hanche: 'ligaments and capsule of hip', gorge: 'pharynx', tete: 'arterial circle of brain', colonne: 'spinal nerve roots' };

export function createStudio({ catalog, cards, loadOrgan, toast, save, quiz, locked, onLocked, onViewer, extras = () => [] }) {
  let viewer = null, organ = null, token = 0;
  const state = { shell: 1, explode: 0, clip: { axis: 0, position: 0.5 }, labels: false, selection: new Set(), hidden: new Set() };
  const SHELL_NAMES = ['opaques', 'transparentes', 'retirées'];
  // Les fonctionnalites (relecture) sont prevenues de l'organe ouvert et de la structure choisie.
  let watcher = null;

  function ensureViewer() {
    if (viewer) return;
    viewer = new StudioViewer($('studio-view'));
    onViewer(viewer);
    viewer.start();
    bindViewer();
  }

  // ---- Choix de l'organe
  async function open(id) {
    ensureViewer();
    const next = catalog.organs.find(o => o.id === id) || catalog.organs[0];
    if (locked(next.id)) {
      onLocked();
      return organ ? undefined : open(catalog.organs.find(o => !locked(o.id)).id);
    }
    quiz.stop();
    const mine = ++token;
    for (const b of $('organ-list').children) b.classList.toggle('on', b.dataset.id === next.id);
    $('studio-loading').hidden = false;
    let data;
    try { data = await loadOrgan(next.id); } catch { $('studio-loading').hidden = true; return toast('Organe non chargé. Réessayez.'); }
    if (mine !== token) return;
    organ = next;
    Object.assign(state, { shell: 1, explode: 0, selection: new Set(), hidden: new Set() });
    state.clip.axis = 0;
    $('s-explode').value = 0;
    $('s-clip').value = 0.5;

    // L'organe est recentre sur l'origine.
    const all = new THREE.Box3();
    for (const p of organ.parts) { all.expandByPoint(new THREE.Vector3(...p.mesh.min)); all.expandByPoint(new THREE.Vector3(...p.mesh.max)); }
    const center = all.getCenter(new THREE.Vector3()).toArray();
    const parts = organ.parts.map(p => ({
      ...p, mesh: { ...p.mesh, min: p.mesh.min.map((v, a) => v - center[a]), max: p.mesh.max.map((v, a) => v - center[a]) },
    }));
    viewer.load(parts);
    await viewer.addLayer(0, data);
    if (mine !== token) return;
    const size = all.getSize(new THREE.Vector3()).length();
    viewer.ao.updateGtaoMaterial({ radius: size * 0.045, thickness: size * 0.04, distanceExponent: 1.4, scale: 1.25, samples: 16 });

    $('studio-title').textContent = organ.fr;
    $('studio-sub').textContent = organ.sub;
    $('studio-credit').textContent = `${studioCredit(organ)}. Couleurs et grain illustratifs. Noms français non relus. Aucun usage diagnostique.`;
    const card = cardFor(organ.id);
    $('studio-card').replaceChildren(...extras(organ.id), ...card, ...(organ.id === 'cerveau' ? [legend()] : []));
    $('studio-count').textContent = `${organ.parts.length} structures · ${Math.round(organ.triangles / 1000).toLocaleString('fr-FR')} 000 triangles`;
    $('s-shell').hidden = !organ.parts.some(p => p.shell);
    $('s-filter').value = '';
    renderParts();
    watcher?.organ(organ);
    refresh();
    viewer.flyTo(viewer.visibleBox(), directionOf(organ.id), true);
    viewer.materialize();
    $('studio-loading').hidden = true;
  }

  function cardFor(id) {
    const key = CARD_KEYS[id];
    const text = key && (cards[key] || cards[`* ${key}`] || cards[`right ${key}`]);
    // Sans fiche d'organe propre, la fiche d'anatomie de l'ensemble en tient lieu.
    if (!text) {
      const general = OVERVIEW[id] && anatomyCard(OVERVIEW[id]);
      return general ? anatomyNodes(general) : [];
    }
    const list = document.createElement('ul'), source = document.createElement('p');
    source.className = 'meta';
    const names = [];
    for (const line of text.split('\n')) {
      if (line.startsWith('•')) list.append(Object.assign(document.createElement('li'), { textContent: line.slice(1).trim() }));
      else if (line.startsWith('Source')) names.push(line);
    }
    source.textContent = `${names.join(' · ')} · non relue`;
    return [list, source];
  }

  function legend() {
    const box = document.createElement('div');
    box.className = 'legend';
    for (const [, color, label] of [...BRAIN, [null, '#8b8d92', 'Nom à vérifier']]) {
      const item = document.createElement('span'), dot = document.createElement('i');
      dot.style.background = color;
      item.append(dot, label);
      box.append(item);
    }
    return box;
  }

  // ---- Affichage
  const inShell = i => organ.parts[i].shell;
  function refresh() {
    if (!organ) return;
    const chosen = state.selection;
    viewer.context = chosen.size > 0;
    viewer.apply(i => {
      // Rachis eclate : les vertebres redeviennent pleines et s'ecartent de la moelle.
      const opening = state.explode && organ.id === 'rachis';
      const shell = inShell(i) && !opening, picked = chosen.has(i);
      let shown = !state.hidden.has(i), ghost = false;
      if (shell && !picked) {
        if (state.shell === 1) ghost = true;
        if (state.shell === 2) shown = false;
      }
      if (chosen.size && !picked) ghost = true;
      if (state.explode && (shell || (chosen.size && !picked))) shown = picked;
      return { shown, ghost, selected: picked };
    });
    // Plus l'organe compte de pieces, plus chaque contour doit etre discret.
    // Pendant un exercice, l'organe doit rester lisible autour de la structure demandee.
    viewer.fade.value = chosen.size ? Math.min(0.8, Math.max(0.2, 16 / organ.parts.length) * (quiz.active ? 2.4 : 1)) : 1;
    const solids = [];
    viewer.parts.forEach(item => { if (item) { item.goal.set(0, 0, 0); if (item.mesh.visible && !item.ghost) solids.push(item); } });
    if (state.explode && organ.id === 'rachis' && !chosen.size) {
      const middle = viewer.visibleBox().getCenter(new THREE.Vector3()).y;
      for (const item of solids) {
        const side = organ.parts[item.index].group === 'VH_M_spinal_cord' ? -1 : 1;
        item.goal.set(side * 0.075 * state.explode, (item.center.y - middle) * 0.45 * state.explode, 0);
      }
    } else if (state.explode) spread(chosen.size > 1 || !chosen.size ? solids : [], state.explode);
    viewer.setClip(state.clip.axis, state.clip.position, false, 0.5);
    $('s-shell-label').textContent = `Enveloppes ${SHELL_NAMES[state.shell]}`;
    for (const b of $('s-axes').children) b.classList.toggle('on', Number(b.dataset.axis) === state.clip.axis);
    for (const row of $('part-list').children) {
      const i = Number(row.dataset.i);
      row.classList.toggle('on', chosen.has(i));
      row.classList.toggle('off', state.hidden.has(i));
    }
    scheduleLabels();
  }

  function renderParts() {
    const query = fold($('s-filter').value.trim());
    const order = organ.parts.map((_, i) => i)
      .filter(i => !query || fold(`${organ.parts[i].fr} ${organ.parts[i].en}`).includes(query))
      .sort((a, b) => nameOf(organ.parts[a]).localeCompare(nameOf(organ.parts[b]), 'fr', { numeric: true }));
    $('part-list').replaceChildren(...order.map(i => {
      const row = document.createElement('li');
      row.dataset.i = i;
      const pickButton = document.createElement('button');
      pickButton.className = 'part';
      const dot = document.createElement('i');
      dot.style.background = `#${tint(organ.parts[i]).getHexString()}`;
      pickButton.append(dot, Object.assign(document.createElement('span'), { textContent: nameOf(organ.parts[i]) }));
      pickButton.onclick = e => choose(i, e.ctrlKey || e.metaKey, true);
      const eye = document.createElement('button');
      eye.className = 'eye';
      eye.title = 'Masquer ou afficher';
      eye.setAttribute('aria-label', `Masquer ou afficher ${nameOf(organ.parts[i])}`);
      eye.onclick = () => { if (!state.hidden.delete(i)) state.hidden.add(i); state.selection.delete(i); refresh(); showPicked(); };
      row.append(pickButton, eye);
      return row;
    }));
    if (!order.length) $('part-list').append(Object.assign(document.createElement('li'), { textContent: 'Aucune structure de ce nom.' }));
  }

  function showPicked() {
    const [first] = state.selection;
    $('picked').hidden = first === undefined;
    watcher?.part(state.selection.size === 1 ? organ.parts[first] : null);
    if (first === undefined) return;
    const part = organ.parts[first];
    $('picked-name').textContent = state.selection.size > 1 ? `${state.selection.size} structures` : nameOf(part);
    $('picked-name').dataset.fr = state.selection.size > 1 ? '' : french(part);
    $('picked-latin').textContent = state.selection.size > 1 ? '' : part.unverified
      ? `Le modèle source la nomme « ${part.origin} », ce que sa position contredit. Nom à faire valider.` : names.en ? french(part) : part.en;
    if (school) {
      const simple = state.selection.size === 1 ? organCard(part.en) : null;
      $('picked-card').replaceChildren(...(simple ? [el('p', simple.what, { className: 'lead' }), el('p', simple.role), el('p', CREDIT, { className: 'meta' })] : [el('p', 'Cette partie n’a pas encore d’explication à ce niveau.', { className: 'meta' })]));
      return;
    }
    const one = state.selection.size === 1, card = one ? anatomyCard(part.en) : null, muscle = one ? muscleNamed(part.en) : null;
    $('picked-card').replaceChildren(...(card ? anatomyNodes(card) : []), ...(muscle ? muscleBlock(muscle) : []));
  }

  function choose(i, add, recentre) {
    if (i === null) state.selection.clear();
    else if (add) { if (!state.selection.delete(i)) state.selection.add(i); }
    else state.selection = state.selection.size === 1 && state.selection.has(i) ? new Set() : new Set([i]);
    for (const k of state.selection) state.hidden.delete(k);
    refresh();
    showPicked();
    if (recentre) frame();
  }

  // ---- Exercice : nommer la structure mise en evidence.
  function exercise() {
    const byName = new Map();
    organ.parts.forEach((part, i) => {
      if (part.shell || part.unverified) return;
      // Les lettres qui distinguent deux segments d'une meme structure ("veine cave a / b") sont ignorees.
      const name = nameOf(part).replace(/ [a-d]$/, '');
      if (!byName.has(name)) byName.set(name, { name, ids: new Set(), group: part.group });
      byName.get(name).ids.add(i);
    });
    const show = ids => {
      state.selection = new Set(ids);
      for (const i of ids) state.hidden.delete(i);
      refresh();
    };
    const hooks = {
      pool: () => [...byName.values()],
      ask: target => {
        state.hidden = new Set();
        state.explode = 0;
        state.clip.axis = 0;
        $('s-explode').value = 0;
        show(target.ids);
        viewer.flyTo(viewer.visibleBox(), directionOf(organ.id));
      },
      reveal: () => {},
      clear: () => { state.selection = new Set(); refresh(); showPicked(); },
      review: target => { show(target.ids); showPicked(); frame(); },
    };
    if (!quiz.start(hooks, 'name')) toast('Cet organe compte trop peu de structures pour un exercice.');
  }

  // Cadre la selection sans plonger la camera dans l'organe.
  function frame(whole) {
    if (!state.selection.size) return viewer.flyTo(viewer.visibleBox());
    const box = viewer.visibleBox(k => state.selection.has(k));
    const longest = v => Math.max(v.x, v.y, v.z);
    const organSize = longest(viewer.visibleBox().getSize(new THREE.Vector3()));
    const edge = Math.max(longest(box.getSize(new THREE.Vector3())) * 1.7, organSize * (whole ? 0.85 : 0.62));
    viewer.flyTo(new THREE.Box3().setFromCenterAndSize(box.getCenter(new THREE.Vector3()), new THREE.Vector3(edge, edge, edge)));
  }

  // ---- Etiquettes
  let items = [], timer = 0;
  function scheduleLabels() {
    clearTimeout(timer);
    timer = setTimeout(() => { computeLabels(); drawLabels(); }, 120);
  }
  function computeLabels() {
    items = [];
    if (!state.labels || !organ) return;
    const seen = new Set();
    const candidates = viewer.parts.filter(p => p && p.mesh.visible && !p.ghost)
      .map(p => ({ p, size: p.box.getSize(new THREE.Vector3()).lengthSq() })).sort((a, b) => b.size - a.size);
    for (const { p } of candidates) {
      if (items.length >= (isSmall() ? 8 : 22)) break;
      const name = nameOf(organ.parts[p.index]);
      if (seen.has(name)) continue;
      seen.add(name);
      items.push({ name, point: p.center.clone().add(p.offset) });
    }
  }
  function drawLabels() {
    if (quiz.active) items = [];
    const full = isSmall() || document.body.classList.contains('present');
    placeLabels({
      viewer, items, lines: $('s-lines'), box: $('s-labels'),
      low: isSmall() ? 6 : $('organ-list').getBoundingClientRect().right + 12,
      high: full ? window.innerWidth - 6 : $('studio-info').getBoundingClientRect().left - 12,
      top: 84, bottom: window.innerHeight - 96, gap: 60,
    });
  }

  // ---- Commandes
  function bindViewer() {
    const canvas = viewer.canvas;
    let down = null, hoverAt = 0;
    canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, button: e.button }; viewer.flight = null; });
    canvas.addEventListener('pointerup', e => {
      if (!down || down.button !== 0 || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { down = null; return; }
      down = null;
      const hit = viewer.pick(e.clientX, e.clientY);
      if (hit) choose(hit.index, e.ctrlKey || e.metaKey, false);
      else if (state.selection.size) choose(null, false, false);
    });
    canvas.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const tip = $('tip');
      if (e.buttons || performance.now() - hoverAt < 70) { if (e.buttons) tip.hidden = true; return; }
      hoverAt = performance.now();
      const hit = viewer.pick(e.clientX, e.clientY);
      viewer.setHover(hit ? hit.index : null);
      tip.hidden = !hit;
      if (hit) {
        tip.textContent = nameOf(organ.parts[hit.index]);
        tip.style.left = `${Math.min(e.clientX + 16, window.innerWidth - tip.offsetWidth - 8)}px`;
        tip.style.top = `${e.clientY + 16}px`;
      }
    });
    canvas.addEventListener('pointerleave', () => { $('tip').hidden = true; viewer.setHover(null); });
    viewer.controls.addEventListener('change', () => {
      $('s-labels').style.opacity = 0.25;
      clearTimeout(timer);
      drawLabels();
      timer = setTimeout(() => { $('s-labels').style.opacity = 1; computeLabels(); drawLabels(); }, 180);
    });
    let moving = false;
    viewer.onFrame.push(() => {
      const now = viewer.parts.some(p => p && p.offset.distanceToSquared(p.goal) > 1e-8);
      if (moving && !now) scheduleLabels();
      moving = now;
    });
    window.addEventListener('resize', () => { viewer.resize(); scheduleLabels(); });
  }

  function reframe() { viewer.flyTo(viewer.visibleBox()); }
  $('s-explode').oninput = e => { state.explode = Number(e.target.value); refresh(); reframe(); };
  $('s-shell').onclick = () => { state.shell = (state.shell + 1) % 3; refresh(); };
  for (const b of $('s-axes').children) b.onclick = () => {
    const axis = Number(b.dataset.axis);
    state.clip.axis = state.clip.axis === axis ? 0 : axis;
    refresh();
  };
  $('s-clip').oninput = e => { state.clip.position = Number(e.target.value); if (!state.clip.axis) state.clip.axis = 2; refresh(); };
  $('s-labels-btn').onclick = () => { state.labels = !state.labels; $('s-labels-btn').classList.toggle('on', state.labels); computeLabels(); drawLabels(); };
  $('s-spin').onclick = () => {
    viewer.controls.autoRotate = !viewer.controls.autoRotate;
    viewer.controls.autoRotateSpeed = 1.6;
    $('s-spin').classList.toggle('on', viewer.controls.autoRotate);
  };
  $('s-quiz').onclick = exercise;
  $('s-present').onclick = () => {
    const on = document.body.classList.toggle('present');
    $('s-present').classList.toggle('on', on);
    viewer.resize();
    scheduleLabels();
  };
  $('s-reset').onclick = () => {
    Object.assign(state, { shell: 1, explode: 0, selection: new Set(), hidden: new Set() });
    state.clip.axis = 0;
    $('s-explode').value = 0;
    $('s-filter').value = '';
    renderParts();
    refresh();
    showPicked();
    viewer.flyTo(viewer.visibleBox(), directionOf(organ.id));
  };
  $('s-filter').oninput = () => { renderParts(); refresh(); };
  $('picked-close').onclick = () => choose(null, false, true);
  $('picked-only').onclick = () => {
    state.hidden = new Set(organ.parts.map((_, i) => i).filter(i => !state.selection.has(i)));
    refresh();
    viewer.flyTo(viewer.visibleBox());
  };

  function renderList() {
    const items = catalog.organs.map(o => {
      const button = document.createElement('button');
      button.dataset.id = o.id;
      button.classList.toggle('on', o.id === organ?.id);
      if (o.thumb) button.append(Object.assign(document.createElement('img'), { src: o.thumb, alt: '' }));
      const text = document.createElement('span');
      const title = Object.assign(document.createElement('b'), { textContent: o.fr });
      if (locked(o.id)) title.append(Object.assign(document.createElement('span'), { className: 'lock', textContent: 'Pro' }));
      text.append(title, Object.assign(document.createElement('small'), { textContent: o.sub }));
      button.append(text);
      button.onclick = () => open(o.id);
      return button;
    });
    // Les ensembles propres au corps feminin sont annonces par un intertitre.
    const first = catalog.organs.findIndex(o => o.sex === 'f');
    if (first >= 0) items.splice(first, 0, Object.assign(document.createElement('h2'), { textContent: 'Anatomie féminine' }));
    const region = catalog.organs.findIndex(o => o.region);
    if (region >= 0) items.splice(region, 0, Object.assign(document.createElement('h2'), { textContent: 'Régions' }));
    $('organ-list').replaceChildren(...items);
  }
  renderList();

  // ---- Liens de vue
  function snapshot() {
    if (!organ) return null;
    return {
      m: 'o', o: organ.id, s: [...state.selection].map(i => organ.parts[i].id).join('|'), sh: state.shell === 1 ? '' : state.shell,
      x: state.explode || '', cl: state.clip.axis ? `${state.clip.axis},${state.clip.position}` : '',
    };
  }
  async function restore(view) {
    // Le meme organe n'est pas recharge : les etapes d'un cours s'enchainent sans coupure.
    if (organ?.id !== view.o) await open(view.o);
    else { quiz.stop(); state.hidden = new Set(); }
    if (!organ || organ.id !== view.o) return false;
    const wanted = new Set((view.s || '').split('|'));
    state.selection = new Set(organ.parts.map((_, i) => i).filter(i => wanted.has(organ.parts[i].id)));
    state.shell = view.sh ? Number(view.sh) % 3 : 1;
    state.explode = Math.min(1, Number(view.x) || 0);
    if (view.h) state.hidden = new Set(view.h.split('.').map(Number).filter(n => Number.isInteger(n) && organ.parts[n]));
    const [axis, position] = (view.cl || '0,0.5').split(',').map(Number);
    Object.assign(state.clip, { axis: [1, 2, 3].includes(axis) ? axis : 0, position: Number.isFinite(position) ? position : 0.5 });
    $('s-explode').value = state.explode;
    $('s-clip').value = state.clip.position;
    refresh();
    showPicked();
    return true;
  }
  const subject = () => {
    if (!organ) return 'Organes en détail';
    const [first] = state.selection;
    const part = first === undefined ? null : organ.parts[first];
    return `${organ.fr}${part ? ` › ${nameOf(part)} (${part.en}, ${part.id})` : ''} — ${studioCredit(organ)}`;
  };

  return {
    snapshot, restore, subject, renderList, scheduleLabels,
    renamed() { if (organ) { renderParts(); refresh(); showPicked(); scheduleLabels(); } },
    watch(next) { watcher = next; if (organ) { watcher.organ(organ); showPicked(); } },
    show() {
      ensureViewer();
      viewer.resize();
      if (!organ) return open('coeur');
      scheduleLabels();
    },
    capture() { viewer.render(true); return save(viewer.canvas); },
    open, state,
    // Designation d'une piece par son numero (realite virtuelle).
    pick: i => choose(i, false, false),
    nameOfPart: i => nameOf(organ.parts[i]),
    get organ() { return organ; },
    get viewer() { return viewer; },
  };
}
