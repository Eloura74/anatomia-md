// Atelier d'organes : un organe a la fois, en pleine finesse (Human Reference Atlas, CC BY 4.0).
import * as THREE from 'three';
import { Viewer } from './viewer.js';
import { spread } from './layout.js';

const $ = id => document.getElementById(id);
const fold = s => s.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const nameOf = p => cap(p.fr || p.en);

// Cerveau : une teinte par grande region, pour se reperer (l'ordre des regles compte).
const BRAIN = [
  [/ventricle|aqueduct|central_canal|_horn_/, '#7fb6d6', 'Ventricules'],
  [/white_matter|corpus_callosum|commissure|_tract|radiation|chiasm|fornix/, '#e8e0cc', 'Substance blanche'],
  [/cerebell|vermis/, '#b9735f', 'Cervelet'],
  [/thalam|geniculate|habenul|pineal|zona_incerta|hth|pretectal|pulvinar|ventral_posterior|midline_nuclear/, '#d8b25a', 'Diencéphale'],
  [/caudate|putamen|pallidus|accumbens|claustrum|basal_forebrain|subthalamic/, '#8fae72', 'Noyaux de la base'],
  [/insula|limen/, '#c58fb0', 'Insula'],
  [/cingulate|hippocamp|amygd|isthmus|septal|lateral_nucleus|medial_nucleus|central_nuclear|cortical_nucleus|stria_terminalis/, '#a877a8', 'Système limbique'],
  [/frontal|precentral|orbital|gyrus_rectus|paracentral_lobule_rostral|rostral_gyrus|subcallosal/, '#d98c7a', 'Lobe frontal'],
  [/parietal|postcentral|supramarginal|angular|precuneus|paracentral_lobule_caudal/, '#d9bd8b', 'Lobe pariétal'],
  [/occipital_pole|_occipital_gyrus|cuneus|lingual/, '#8d9fc9', 'Lobe occipital'],
  [/temporal|heschl|planum|fusiform|perirhinal|ambiens/, '#7faf9f', 'Lobe temporal'],
  [/olfactory|piriform/, '#cdb46f', 'Régions olfactives'],
  [/pons|pontine|medulla|midbrain|substantia|colliculus|peduncle|red_nucleus|olive/, '#c9a08a', 'Tronc cérébral'],
];
const DIRECTIONS = { cerveau: [1, 0.22, 0.62], genou: [0.45, 0.12, 1], rachis: [0.85, 0.1, 0.55], oeil: [0.45, 0.25, 1], reins: [0, 0.06, 1], pelvis: [0.6, 0.18, 1] };
const directionOf = id => new THREE.Vector3(...(DIRECTIONS[id] || [0.22, 0.12, 1]));

// Couleurs conventionnelles des planches d'anatomie ; a defaut, celle de la source.
const TINTS = [
  [/portal_vein/, '#5b63b0'],
  [/(vein|vena|coronary_sinus)/, '#3d5fb4'],
  [/(artery|aort|trunk|branch|descending_artery)/, '#b5332b'],
  [/pulmonary_vein/, '#b5473d'],
  [/nerve/, '#e3c25a'],
  [/(bile|hepatic_duct|cystic_duct|gallbladder)/, '#6f8f4e'],
  [/(duct)/, '#8fa968'],
  [/(cartilage|trachea|bronch|carina)/, '#c9d3cf'],
  [/(ligament|tendon|enthesis|fibromuscular)/, '#d9cfb8'],
  [/(valve)/, '#e3cbb4'],
  [/papillary|muscle|rectus|oblique_extraocular|cricoaryt|thyroaryt|vocalis|arytenoid$|cricothyroid|thyroepi/, '#93332c'],
  [/(vertebra|femur|tibia|fibula|patella|sacrum|coccyx|ilium|ischium|pubis|condyle)/, '#ddd0b2'],
  [/(atrium)/, '#a8453f'],
  [/(ventricle$|heart_left|heart_right|interventricular)/, '#8f2b28'],
  [/liver|hepatic|segment$|caudate_lobe|quadrate/, null],
];
function tint(part) {
  const id = part.id.toLowerCase();
  if (part.unverified) return new THREE.Color('#8b8d92');
  // Segments pulmonaires : une teinte par segment, comme sur les planches.
  if (part.group === 'VH_M_lungs') {
    let n = 0;
    for (const c of part.id.replace(/^VH_M_(left|right)_/, '')) n = (n * 31 + c.charCodeAt(0)) >>> 0;
    return new THREE.Color().setHSL(((n % 11) / 11 + 0.02) % 1, 0.34, 0.62, THREE.SRGBColorSpace);
  }
  if (part.group === 'VH_M_spleen') return new THREE.Color('#7e3a4c');
  if (part.group === 'VH_M_urinary_bladder') return new THREE.Color('#c4897c');
  if (part.group === 'VH_M_prostate_gland' && !/duct/.test(id)) return new THREE.Color(/peripheral/.test(id) ? '#b9806a' : /central/.test(id) ? '#c99a62' : /transition/.test(id) ? '#8c9a74' : '#c2907c');
  if (part.group === 'Allen_brain') {
    const region = BRAIN.find(([re]) => re.test(id));
    if (region) return new THREE.Color(region[1]);
  } else {
    for (const [re, color] of TINTS) if (re.test(id)) {
      if (color) return new THREE.Color(color);
      break;
    }
  }
  const color = new THREE.Color().setRGB(...part.color, THREE.LinearSRGBColorSpace);
  // Les teintes tres sombres de la source sont relevees pour garder le modele lisible.
  const hsl = color.getHSL({}, THREE.SRGBColorSpace);
  return color.setHSL(hsl.h, Math.min(0.62, hsl.s), Math.max(0.32, Math.min(0.72, hsl.l)), THREE.SRGBColorSpace);
}

// Grain de surface : perturbe la normale pour accrocher la lumiere (illustratif, pas histologique).
function grain(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', /* glsl */`
    #include <normal_fragment_maps>
    {
      float height = noise3(vObject * 520.0) * 0.65 + noise3(vObject * 1500.0) * 0.35;
      vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
      vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
      float det = dot(dpx, r1);
      vec3 gradient = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2);
      normal = normalize(abs(det) * normal - gradient * 0.00042);
    }`);
}

class StudioViewer extends Viewer {
  constructor(canvas) {
    super(canvas, { parts: [] });
    this.camera.near = 0.002;
    this.camera.updateProjectionMatrix();
    this.minFrame = 0.02;
    this.controls.minDistance = 0.012;
    this.scene.environmentIntensity = 0.62;
    this.renderer.toneMappingExposure = 1.12;
    this.minRatio = 1.5;
    this.ratio = Math.min(2, Math.max(window.devicePixelRatio || 1, 1.5));
    this.floor.visible = false;
  }

  load(parts) {
    this.generation = (this.generation || 1) + 1;
    for (const item of this.parts) {
      if (!item) continue;
      this.body.remove(item.mesh);
      item.mesh.geometry.dispose();
      item.solid.dispose();
      item.glassMaterial?.dispose();
    }
    this.meta = { parts };
    this.parts = parts.map(() => null);
    this.hovered = null;
    this.flight = null;
  }

  material(part, axis) {
    const muscle = /ventricle$|heart_|atrium|papillary|muscle|rectus|oblique_extraocular|interventricular/.test(part.id.toLowerCase())
      && part.group !== 'Allen_brain';
    const color = tint(part);
    const material = new THREE.MeshPhysicalMaterial({
      color, roughness: 0.46, metalness: 0, side: THREE.DoubleSide, dithering: true, clippingPlanes: this.planes,
      clearcoat: 0.42, clearcoatRoughness: 0.24, sheen: 0.3, sheenRoughness: 0.6,
      sheenColor: color.clone().lerp(new THREE.Color('#ffd9cf'), 0.45),
    });
    return this.decorate(material, { fiber: muscle ? 0.55 : 0, grain: 0.4 }, axis, grain);
  }

  // Enveloppes : verre teinte brillant, qui laisse voir les structures internes.
  glassFor(index) {
    // Autour d'une selection : simples contours, qui ne s'accumulent pas en brouillard.
    if (this.context) {
      const glass = super.glassFor(index);
      glass.uniforms.uColor.value.set(this.stage.light ? '#5d7590' : '#b9cde0');
      return glass;
    }
    const item = this.parts[index];
    if (!item.glassMaterial) {
      item.glassMaterial = new THREE.MeshPhysicalMaterial({
        color: item.solid.color, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false,
        side: THREE.FrontSide, clearcoat: 1, clearcoatRoughness: 0.12, clippingPlanes: this.planes,
      });
    }
    return item.glassMaterial;
  }

  render(sharp) {
    // L'occlusion ambiante ne s'applique qu'aux vues sans transparence.
    if (sharp && this.quality && !this.hasGhosts) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }
}

export function createStudio({ catalog, cards, loadOrgan, toast, save, quiz, locked, onLocked, onViewer }) {
  let viewer = null, organ = null, token = 0;
  const state = { shell: 1, explode: 0, clip: { axis: 0, position: 0.5 }, labels: false, selection: new Set(), hidden: new Set() };
  const SHELL_NAMES = ['opaques', 'transparentes', 'retirées'];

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
    const card = cardFor(organ.id);
    $('studio-card').replaceChildren(...card, ...(organ.id === 'cerveau' ? [legend()] : []));
    $('studio-count').textContent = `${organ.parts.length} structures · ${Math.round(organ.triangles / 1000).toLocaleString('fr-FR')} 000 triangles`;
    $('s-shell').hidden = !organ.parts.some(p => p.shell);
    $('s-filter').value = '';
    renderParts();
    refresh();
    viewer.flyTo(viewer.visibleBox(), directionOf(organ.id), true);
    $('studio-loading').hidden = true;
  }

  function cardFor(id) {
    const keys = { coeur: 'heart', cerveau: 'brain', reins: 'kidney', foie: 'liver', poumons: 'lung', oeil: 'eyeball', pelvis: 'urinary bladder', digestif: 'small intestine', rate: 'spleen' };
    const key = keys[id];
    const text = key && (cards[key] || cards[`* ${key}`] || cards[`right ${key}`]);
    if (!text) return [];
    const list = document.createElement('ul'), source = document.createElement('p');
    source.className = 'meta';
    for (const line of text.split('\n')) {
      if (line.startsWith('•')) list.append(Object.assign(document.createElement('li'), { textContent: line.slice(1).trim() }));
      else if (line.startsWith('Source')) source.textContent = `${line} · non relue`;
    }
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
    if (first === undefined) return;
    const part = organ.parts[first];
    $('picked-name').textContent = state.selection.size > 1 ? `${state.selection.size} structures` : nameOf(part);
    $('picked-latin').textContent = state.selection.size > 1 ? '' : part.unverified
      ? `Le modèle source la nomme « ${part.origin} », ce que sa position contredit. Nom à faire valider.` : part.en;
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
      if (items.length >= (window.innerWidth < 860 ? 8 : 22)) break;
      const name = nameOf(organ.parts[p.index]);
      if (seen.has(name)) continue;
      seen.add(name);
      items.push({ name, point: p.center.clone().add(p.offset) });
    }
  }
  function drawLabels() {
    if (quiz.active) items = [];
    const lines = $('s-lines'), box = $('s-labels');
    lines.replaceChildren();
    box.replaceChildren();
    if (!items.length) return;
    const placed = items.map(l => ({ ...l, at: viewer.project(l.point) })).filter(l => l.at.front);
    const xs = placed.map(l => l.at.x), mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    const small = window.innerWidth < 860;
    const low = small ? 6 : $('organ-list').getBoundingClientRect().right + 12;
    const high = small || document.body.classList.contains('present') ? window.innerWidth - 6 : $('studio-info').getBoundingClientRect().left - 12;
    for (const side of [0, 1]) {
      const members = placed.filter(l => (l.at.x < mean) === (side === 0)).sort((a, b) => a.at.y - b.at.y);
      let next = 84;
      const rows = members.map(l => { const y = Math.max(l.at.y - 9, next); next = y + 23; return y; });
      let limit = window.innerHeight - 96;
      for (let k = rows.length - 1; k >= 0; k--) { rows[k] = Math.max(84, Math.min(rows[k], limit - 23)); limit = rows[k]; }
      members.forEach((l, k) => {
        const span = document.createElement('span');
        span.textContent = l.name;
        box.append(span);
        const w = span.offsetWidth;
        const x = Math.max(low, Math.min(side === 0 ? Math.min(...xs) - 60 - w : Math.max(...xs) + 60, high - w));
        span.style.left = `${x}px`;
        span.style.top = `${rows[k]}px`;
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        for (const [key, value] of Object.entries({ x1: l.at.x, y1: l.at.y, x2: side === 0 ? x + w + 2 : x - 2, y2: rows[k] + 10 })) line.setAttribute(key, value);
        lines.append(line);
      });
    }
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
    $('organ-list').replaceChildren(...catalog.organs.map(o => {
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
    }));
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
    await open(view.o);
    if (!organ || organ.id !== view.o) return false;
    const wanted = new Set((view.s || '').split('|'));
    state.selection = new Set(organ.parts.map((_, i) => i).filter(i => wanted.has(organ.parts[i].id)));
    state.shell = view.sh ? Number(view.sh) % 3 : 1;
    state.explode = Math.min(1, Number(view.x) || 0);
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
    return `${organ.fr}${part ? ` › ${nameOf(part)} (${part.en}, ${part.id})` : ''} — Human Reference Atlas`;
  };

  return {
    snapshot, restore, subject, renderList, scheduleLabels,
    show() {
      ensureViewer();
      viewer.resize();
      if (!organ) return open('coeur');
      scheduleLabels();
    },
    capture() { viewer.render(true); return save(viewer.canvas); },
    open, state,
    get organ() { return organ; },
    get viewer() { return viewer; },
  };
}
