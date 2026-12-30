// Laboratoires du lycee : reflexe rotulien, glycemie, sarcomere. Chacun prend la scene, et rend une fonction qui la libere.
// Regles dans lycee-rules.js. Le nerf, le marteau, le siege et le sarcomere sont dessines : ils ne sont pas dans le modele.
import * as THREE from 'three';
import { app, state, original } from '../../core/app.js';
import { el } from '../../core/dom.js';
import { toast } from '../../core/toast.js';
import { refresh } from '../../body/visibility.js';
import { rest, setEffect, clearEffects } from '../../engine/effects.js';
import { createWalker, SEGMENT } from '../physiology/walker.js';
import { createTrack } from '../../engine/track.js';
import { scrubTo, startPhysiology } from '../physiology/player.js';
import { PEOPLE, ACTIN, MYOSIN, newBlood, reflexAnswer, reflexTimes, sarcomere, stepBlood } from './lycee-rules.js';

export const LYCEE = { now: null };
const still = window.matchMedia('(prefers-reduced-motion: reduce)');
const choices = (name, list, set) => {
  const row = el('div', null, { className: 'seg', role: 'group' });
  row.setAttribute('aria-label', name);
  list.forEach(([label, value], n) => row.append(el('button', label, { className: n ? '' : 'on', onclick: e => { for (const b of row.children) { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-pressed', String(b === e.currentTarget)); } set(value); } })));
  [...row.children].forEach((b, n) => b.setAttribute('aria-pressed', String(!n)));
  return row;
};
function sheet(canvas, draw) {
  const ratio = Math.min(2, window.devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w) return;
  if (canvas.width !== Math.round(w * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
  const g = canvas.getContext('2d'), style = getComputedStyle(canvas), color = name => style.getPropertyValue(name).trim();
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);
  g.font = '11px sans-serif'; g.lineJoin = 'round';
  draw(g, w, h, color);
}
// Boucle d'un laboratoire : s'arrete d'elle-meme quand le cahier change de page.
function loop(host, step) {
  let last = performance.now(), on = true;
  const frame = now => { if (!on) return; if (!host.isConnected) { stopLycee(); return; } step(Math.min(0.1, (now - last) / 1000), now); last = now; requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
  return () => { on = false; };
}
let release = null;
export function stopLycee() { const f = release; release = null; LYCEE.now = null; f?.(); }
function scene(show, style = 'lumiere') {
  const { meta, viewer } = app, all = original(meta.parts);
  state.selection = new Set(); state.isolated = null; state.hidden = new Set(); state.explode = 0;
  viewer.setStyle(style);
  state.scene = i => { const how = !all[i].mute && show(all[i], i); return { shown: !!how, ghost: how === 'ghost', selected: false }; };
  refresh();
  document.body.classList.add('lab');
  return () => { state.scene = null; clearEffects(viewer); viewer.setStyle(app.prefs.get().render); document.body.classList.remove('lab'); refresh(); };
}

// ---- Reflexe rotulien
const QUADS = /^right (rectus femoris|vastus (lateralis|medialis|intermedius))$/, HAMS = /^right semi(tendinosus|membranosus)$|^(long|short) head of right biceps femoris$/;
const SIT = { hip: 86, knee: 88, ankle: -12, toes: 0, shoulder: 14, elbow: 34 }, RAD = Math.PI / 180;
const seated = kick => {
  const leg = k => Object.fromEntries(Object.entries({ ...SIT, knee: SIT.knee - k }).map(([n, v]) => [n, v * RAD]));
  return { right: leg(kick), left: leg(0), pelvis: { turn: 0, tilt: -0.05, list: 0 }, trunk: { turn: 0, tilt: 0.05, list: 0 }, head: 0.18 };
};
const INWARD = [0.12, 0.85, 1], OUTWARD = [1, 0.5, 0.06];

export async function startReflex(host) {
  stopLycee();
  const { viewer, meta } = app, parts = original(meta.parts);
  if (!viewer.bound) toast('Préparation du mouvement…');
  const walker = await createWalker(viewer, parts);
  if (!host.isConnected) return walker.release();
  const close = scene(p => (p.layer === 2 || QUADS.test(p.en) || HAMS.test(p.en) ? 'solid' : false));
  const height = walker.rest(seated(0)) + 0.1;
  walker.set(seated(0), height);
  const extra = new THREE.Group();
  viewer.scene.add(extra);
  const track = createTrack(viewer, walker.ground);
  track.power = 0;
  const at = (point, seg) => walker.follow(point, SEGMENT[seg]), v = (x, y, z) => new THREE.Vector3(x, y, z);
  const J = walker.at, disc = n => { const i = parts.findIndex(p => p.en === n); return viewer.parts[i].center.clone(); };
  // Siege : un plateau sous les cuisses.
  const hip = at(J['right cuisse'], 'right cuisse'), knee = at(J['right jambe'], 'right jambe');
  const seat = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.52, 0.05, knee.z - hip.z + 0.1)), new THREE.LineBasicMaterial({ color: '#4d8fc4', transparent: true, opacity: 0.7 }));
  seat.position.set(0, Math.min(hip.y, knee.y) - 0.115, (hip.z + knee.z) / 2 - 0.12);
  extra.add(seat);
  // Marteau : manche et tete, qui basculent vers le tendon.
  const tendon = at(J['right jambe'].clone().add(v(0, -0.035, 0.045)), 'right jambe'), hammer = new THREE.Group();
  const steel = new THREE.MeshBasicMaterial({ color: '#9fc6e4' }), rubber = new THREE.MeshBasicMaterial({ color: '#e0654a' });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0045, 0.2, 12), steel); handle.position.y = 0.1; handle.position.z = 0.03;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.05, 20), rubber); head.rotation.x = Math.PI / 2; head.position.z = 0.028;
  hammer.add(handle, head); hammer.position.copy(tendon); extra.add(hammer);
  // Trajet dessine : du muscle a l'aine, le long de la colonne, jusqu'a la moelle, puis retour.
  const spindle = viewer.parts[parts.findIndex(p => p.en === 'right rectus femoris')].center.clone(), root = disc('intervertebral disk of third lumbar vertebra'), cord = disc('intervertebral disk of twelfth thoracic vertebra');
  const way = side => [
    at(spindle.clone().add(v(side * 0.006, 0, 0)), 'right cuisse'),
    at(J['right cuisse'].clone().add(v(side * 0.006, -0.05, 0.035)), 'right cuisse'),
    at(J['right cuisse'].clone().add(v(side * 0.006 + 0.01, 0.05, 0.03)), 'pelvis'),
    at(root.clone().add(v(-0.05 + side * 0.005, -0.05, 0)), 'pelvis'),
    at(root.clone().add(v(-0.022 + side * 0.003, 0, -0.028)), 'lombes'),
    at(cord.clone().add(v(-0.003 + side * 0.003, 0, -0.036)), 'lombes'),
  ];
  const curves = [new THREE.CatmullRomCurve3(way(1)), new THREE.CatmullRomCurve3(way(-1))], length = curves[0].getLength();
  const wires = curves.map((c, n) => { const m = new THREE.Mesh(new THREE.TubeGeometry(c, 90, 0.0022, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(...(n ? OUTWARD : INWARD)), transparent: true, opacity: 0.45, depthTest: false })); m.renderOrder = 12; extra.add(m); return m; });
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.009, 20, 14), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false })); spark.renderOrder = 13; spark.visible = false; extra.add(spark);
  const relay = new THREE.Mesh(new THREE.SphereGeometry(0.012, 20, 14), new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0, depthTest: false })); relay.renderOrder = 13; relay.position.copy(curves[0].getPoint(1)); extra.add(relay);
  const quads = [], hams = [];
  parts.forEach((p, i) => { if (viewer.parts[i]) { if (QUADS.test(p.en)) quads.push(viewer.parts[i]); else if (HAMS.test(p.en)) hams.push(viewer.parts[i]); } });
  viewer.flyTo(new THREE.Box3(v(-0.42, tendon.y - 0.42, hip.z - 0.15), v(0.25, at(cord, 'lombes').y + 0.22, knee.z + 0.25)), v(-1, 0.22, 0.75));

  const mine = LYCEE.now = { length, speed: 50, force: 0.7, cut: null, t: -1, answer: 0, latency: null, rows: [] };
  const speed = el('input', null, { type: 'range', min: 30, max: 70, value: 50, id: 'reflex-speed' }), force = el('input', null, { type: 'range', min: 0, max: 100, value: 70, id: 'reflex-force' });
  const says = el('p', 'Le message est montré très ralenti.', { className: 'hint', role: 'status' }), clock = el('b', '0 ms'), trace = el('canvas'), saidSpeed = el('small', '50 m/s'), saidForce = el('small', 'moyen');
  speed.oninput = () => { mine.speed = Number(speed.value); saidSpeed.textContent = `${mine.speed} m/s`; };
  force.oninput = () => { mine.force = Number(force.value) / 100; saidForce.textContent = mine.force < 0.2 ? 'trop faible' : mine.force < 0.5 ? 'faible' : mine.force < 0.8 ? 'moyen' : 'fort'; };
  const tap = el('button', 'Frapper le tendon', { id: 'reflex-tap', className: 'primary wide', onclick: () => { Object.assign(mine, { t: 0, hit: 0, answer: reflexAnswer(mine.force, mine.cut), times: reflexTimes(length, mine.speed), latency: null }); tap.disabled = true; } });
  const line = (label, input, said) => { const l = el('label', null, { className: 'lab-line' }); l.append(el('span', label), said, input); return l; };
  const gauge = el('div', null, { className: 'gauge' }); gauge.append(el('span', 'Temps depuis le choc'), clock, el('small', 'activité électrique du quadriceps (tracé calculé)'), trace);
  const table = el('p', '', { id: 'reflex-rows', className: 'hint' });
  host.replaceChildren(choices('État du nerf', [['Nerf intact', null], ['Voie sensitive coupée', 'in'], ['Voie motrice coupée', 'out']], value => { mine.cut = value; wires[0].material.opacity = value === 'in' ? 0.08 : 0.45; wires[1].material.opacity = value === 'out' ? 0.08 : 0.45; }),
    line('Force du choc', force, saidForce), line('Vitesse du message', speed, saidSpeed), tap, gauge, says, table,
    el('p', `Trajet dessiné : ${length.toFixed(2).replace('.', ',')} m dans chaque sens. Le trajet est simplifié : il ne suit pas la pièce « nerf fémoral », et la moelle épinière manque dans le modèle.`, { className: 'meta' }));

  const glow = kick => {
    for (const item of quads) { const e = rest(); e.glow = kick > 0.01 ? [1, 0.34, 0.02, 0.2 + kick] : [0, 0, 0, 0]; setEffect(item, e); }
    for (const item of hams) { const e = rest(); e.glow = kick > 0.01 ? [0.05, 0.3, 1, 0.5 * kick] : [0, 0, 0, -0.35]; setEffect(item, e); }
  };
  const draw = () => sheet(trace, (g, w, h, color) => {
    const span = 80, x = t => t / span * w, mid = h * 0.55;
    g.strokeStyle = color('--line'); g.fillStyle = color('--faint'); g.lineWidth = 1;
    for (let t = 0; t <= span; t += 20) { g.beginPath(); g.moveTo(x(t), 0); g.lineTo(x(t), h - 12); g.stroke(); g.fillText(`${t}`, Math.min(w - 14, x(t) + 2), h - 1); }
    g.strokeStyle = '#ff9a3c'; g.lineWidth = 2; g.beginPath();
    const upto = mine.t < 0 ? 0 : Math.min(span, mine.t), { times, answer } = mine;
    for (let t = 0; t <= upto; t += 0.4) {
      const u = times ? (t - times.muscle) / 9 : -1, burst = answer && u > 0 && u < 1 ? Math.sin(u * Math.PI * 2) * Math.sin(u * Math.PI) * answer : 0, shock = t < 2 ? Math.sin(t * 6) * 0.25 : 0;
      g.lineTo(x(t), mid - (burst + shock) * (h * 0.42));
    }
    g.stroke();
  });
  glow(0); setTimeout(draw, 60);
  const stop = loop(host, dt => {
    if (mine.t < 0) { hammer.rotation.x = -0.55; return; }
    // Le marteau tombe d'abord, puis le temps coule au ralenti, puis le mouvement se voit presque a vitesse reelle.
    if (mine.hit < 1) { mine.hit = Math.min(1, mine.hit + dt * (still.matches ? 9 : 3.4)); hammer.rotation.x = -0.55 + 0.55 * mine.hit ** 2; viewer.invalidate(); return; }
    const { times, answer } = mine, seen = answer ? times.muscle + 4 : times.cord + 14;
    mine.t += dt * (still.matches ? 60 : mine.t < seen ? 9 : 130);
    hammer.rotation.x = -0.55 * Math.min(1, mine.t / 20);
    const blocked = mine.force < 0.2 ? 0 : mine.cut === 'in' ? 0.35 : 1;
    if (mine.t < times.cord) { const u = Math.min(blocked, mine.t / times.cord); spark.visible = blocked > 0 && mine.t / times.cord <= blocked; spark.position.copy(curves[0].getPointAt(u)); }
    else if (mine.t < times.muscle && blocked === 1) { const u = (mine.t - times.out) / (times.muscle - times.out), w = Math.max(0, u); spark.visible = !(mine.cut === 'out' && w > 0.35); spark.position.copy(curves[1].getPointAt(1 - Math.min(1, w))); }
    else spark.visible = false;
    relay.material.opacity = blocked === 1 ? Math.exp(-(((mine.t - times.cord) / 4) ** 2)) : 0;
    const e = mine.t - times.muscle, kick = answer && e > 0 ? (e < 110 ? Math.sin(e / 110 * Math.PI / 2) : Math.exp(-(((e - 110) / 170) ** 2)) * Math.cos((e - 110) / 170)) : 0;
    glow(Math.max(0, Math.min(1, e < 110 ? kick * answer * 1.4 : kick * answer)));
    walker.set(seated(38 * answer * kick), height);
    clock.textContent = `${Math.round(mine.t)} ms`;
    draw();
    if (answer && mine.latency === null && e > 0) { mine.latency = times.muscle; says.textContent = `Le muscle répond après ${times.muscle.toFixed(0)} ms.`; mine.rows.push(`${mine.speed} m/s : ${times.muscle.toFixed(0)} ms`); table.textContent = `Mesures : ${mine.rows.slice(-5).join(' · ')}`; }
    if (mine.t > (answer ? times.muscle + 560 : 90)) {
      if (!answer) says.textContent = mine.force < 0.2 ? 'Choc trop faible : le fuseau n’a pas été assez étiré, aucune réponse.' : mine.cut === 'in' ? 'Le message n’atteint pas la moelle : aucune réponse.' : 'La moelle a reçu le message, mais l’ordre n’arrive pas au muscle : aucune réponse.';
      mine.t = -1; mine.done = (mine.done || 0) + 1; tap.disabled = false; spark.visible = false; glow(0); walker.set(seated(0), height);
    }
    viewer.invalidate();
  });
  release = () => { stop(); extra.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); extra.removeFromParent(); track.dispose(); walker.release(); close(); };
}

// ---- Glycemie
const ROLE = { pancreas: /^pancreas$/, liver: /^liver$/, muscle: /quadriceps|vastus|rectus femoris|gluteus maximus|gastrocnemius|soleus|biceps|deltoid|pectoralis major|latissimus/, stomach: /^stomach$/, gut: /^(duodenum|jejunum|ileum.*)$/, vessel: /aorta|vena cava/ };
export async function startGlucose(host) {
  stopLycee();
  const { viewer, meta } = app, role = p => Object.keys(ROLE).find(k => ROLE[k].test(p.en) && (k !== 'muscle' || p.layer === 1));
  const close = scene(p => (role(p) ? 'solid' : p.layer === 2 ? 'ghost' : p.layer === 0 && p.en === 'skin' ? 'ghost' : false));
  const items = original(meta.parts).map((p, i) => viewer.parts[i] && role(p) && { item: viewer.parts[i], role: role(p) }).filter(Boolean);
  viewer.flyTo(new THREE.Box3(new THREE.Vector3(-0.3, 0.86, -0.1), new THREE.Vector3(0.3, 1.36, 0.15)), new THREE.Vector3(0.12, 0.04, 1));
  const mine = LYCEE.now = { who: 'sain', blood: newBlood('sain'), t: 0, effort: 0, dose: 0, points: [] };
  const value = el('b', ''), chart = el('canvas', null, { id: 'glucose-chart' }), says = el('p', '', { className: 'hint', role: 'status' }), hormones = el('canvas', null, { id: 'hormone-chart' });
  const restart = who => { Object.assign(mine, { who, blood: newBlood(who), t: 0, effort: 0, dose: 0, points: [] }); inject.hidden = who !== 'type1'; };
  const row = el('div', null, { className: 'row' }), act = (label, run) => el('button', label, { onclick: run });
  const inject = act('Injecter de l’insuline', () => { mine.dose = 2.2; says.textContent = 'L’insuline injectée remplace celle que le pancréas ne produit plus.'; });
  inject.hidden = true;
  row.append(act('Donner un repas', () => { mine.blood.gut += 1.5; says.textContent = 'Le glucose du repas passe de l’intestin au sang.'; }), act('Faire un effort d’une heure', () => { mine.effort = 1; says.textContent = 'Les muscles consomment davantage de glucose ; le foie en libère.'; }), inject);
  const top = el('div', null, { className: 'gauge' }), low = el('div', null, { className: 'gauge' });
  top.append(el('span', 'Glycémie'), value, el('small', 'grammes de glucose par litre de sang'), chart);
  low.append(el('span', 'Hormones du pancréas'), el('span', ''), el('small', 'insuline en vert, glucagon en orange (part du maximum)'), hormones);
  host.replaceChildren(choices('Personne', Object.entries(PEOPLE).map(([id, p]) => [p.label.replace('Diabète de type', 'Type'), id]), restart), row, says, top, low,
    el('p', 'Simulation simplifiée : une seconde représente dix minutes. Elle montre le sens des variations, pas les valeurs d’un patient, et ne sert à régler aucun traitement.', { className: 'meta' }));
  const SPAN = 12;
  const plot = (canvas, keys, [a, b], marks, band) => sheet(canvas, (g, w, h, color) => {
    const end = Math.max(SPAN, mine.t), x = t => (t - end + SPAN) / SPAN * w, y = k => h - 13 - (Math.min(b, k) - a) / (b - a) * (h - 18);
    if (band) { g.fillStyle = 'rgba(80,200,160,.16)'; g.fillRect(0, y(band[1]), w, y(band[0]) - y(band[1])); }
    g.fillStyle = color('--faint'); g.strokeStyle = color('--line'); g.lineWidth = 1;
    for (const m of marks) { g.beginPath(); g.moveTo(0, y(m)); g.lineTo(w, y(m)); g.stroke(); g.fillText(String(m).replace('.', ','), 2, y(m) - 3); }
    for (let t = Math.ceil((end - SPAN) / 3) * 3; t <= end; t += 3) g.fillText(`${t} h`, Math.max(0, x(t) - 18), h - 1);
    for (const [key, tone] of keys) { g.strokeStyle = tone; g.lineWidth = 2.2; g.beginPath(); for (const p of mine.points) if (p.t > end - SPAN) g.lineTo(x(p.t), y(p[key])); g.stroke(); }
  });
  let drawn = 0;
  const stop = loop(host, (dt, now) => {
    const hours = dt / 6;
    mine.t += hours;
    if (mine.effort) { mine.effort = Math.max(0, mine.effort - hours); }
    mine.dose = Math.max(0, mine.dose - hours * 0.55);
    mine.blood = stepBlood(mine.blood, mine.who, hours, { effort: mine.effort ? 1 : 0, dose: Math.min(0.75, mine.dose) });
    if (now - drawn < 90) return;
    drawn = now;
    const { glucose, insulin, glucagon, gut } = mine.blood;
    mine.points.push({ t: mine.t, glucose, insulin, glucagon });
    while (mine.points.length > 2 && mine.points[0].t < mine.t - SPAN - 1) mine.points.shift();
    value.textContent = glucose.toFixed(2).replace('.', ',');
    plot(chart, [['glucose', '#ffd166']], [0.4, 3], [1, 2, 3], [0.7, 1.1]);
    plot(hormones, [['insulin', '#3ddc97'], ['glucagon', '#ff8c42']], [0, 1], [0.5, 1]);
    const store = insulin * PEOPLE[mine.who].response, beat = still.matches ? 0 : 0.12 * Math.sin(now / 300);
    for (const { item, role: r } of items) {
      const e = rest();
      if (r === 'pancreas') e.glow = insulin > glucagon ? [0.05, 1, 0.5, 0.35 + insulin] : [1, 0.45, 0.05, 0.25 + glucagon * 0.7];
      else if (r === 'liver') e.glow = store > 0.2 ? [0.1, 0.9, 0.5, 0.2 + store * 0.8] : [1, 0.5, 0.08, 0.1 + glucagon * 0.55];
      else if (r === 'muscle') e.glow = mine.effort ? [1, 0.35, 0.03, 0.75 + beat] : [0.1, 0.9, 0.5, store > 0.12 ? store * 0.9 : -0.35];
      else if (r === 'stomach') e.glow = [0, 0, 0, -0.5];
      else if (r === 'gut') e.glow = [1, 0.8, 0.2, Math.min(1.1, gut * 0.9)];
      else e.glow = [1, 0.75, 0.2, Math.max(0, Math.min(1, (glucose - 0.8) * 0.6))];
      setEffect(item, e);
    }
    viewer.invalidate();
  });
  release = () => { stop(); close(); };
}

// ---- Du muscle au sarcomere : le coude plie, un sarcomere agrandi se raccourcit.
export async function startSarcomere(host) {
  stopLycee();
  await startPhysiology('coude');
  document.body.classList.add('lab');
  const mine = LYCEE.now = { part: 0 }, slider = el('input', null, { type: 'range', min: 0, max: 100, value: 0, id: 'sarcomere-part' }), canvas = el('canvas', null, { id: 'sarcomere-view' }), list = el('dl', null, { className: 'measures' });
  slider.setAttribute('aria-label', 'Contraction');
  const names = [['Sarcomère', 'length'], ['Bande A (myosine)', 'A'], ['Bande I', 'I'], ['Zone H', 'H']], cells = names.map(([name]) => { const d = el('dd'); list.append(el('dt', name), d); return d; });
  const label = el('label', null, { className: 'lab-line' });
  label.append(el('span', 'Relâché'), el('small', 'Contracté'), slider);
  host.replaceChildren(label, canvas, list, el('p', 'Schéma à l’échelle de quelques micromètres, dessiné : le modèle 3D s’arrête au muscle entier. Longueurs arrondies.', { className: 'meta' }));
  const draw = () => {
    const s = sarcomere(mine.part), unit = v => `${v.toFixed(2).replace('.', ',')} µm`;
    names.forEach(([, key], n) => { cells[n].textContent = unit(s[key]); });
    sheet(canvas, (g, w, h, color) => {
      const scale = w / 5.1, mid = w / 2, rows = 5, gap = (h - 34) / rows;
      for (const k of [-1, 0, 1]) {
        const c = mid + k * s.length * scale, z = side => c + side * s.length / 2 * scale;
        g.fillStyle = 'rgba(214,96,120,.14)'; g.fillRect(c - MYOSIN / 2 * scale, 6, MYOSIN * scale, h - 30);
        for (let r = 0; r < rows; r++) {
          const y = 14 + r * gap;
          g.strokeStyle = '#58b7ff'; g.lineWidth = 2.4;
          for (const side of [-1, 1]) { g.beginPath(); g.moveTo(z(side), y); g.lineTo(z(side) - side * ACTIN * scale, y); g.stroke(); }
          if (r === rows - 1) continue;
          const my = y + gap / 2;
          g.strokeStyle = '#e2607c'; g.lineWidth = 5; g.beginPath(); g.moveTo(c - MYOSIN / 2 * scale, my); g.lineTo(c + MYOSIN / 2 * scale, my); g.stroke();
          g.lineWidth = 1.6;
          for (let m = 0.12; m < MYOSIN / 2; m += 0.11) for (const side of [-1, 1]) for (const up of [-1, 1]) { const x = c + side * m * scale, lean = side * (4 - 7 * ((mine.part * 5 + m * 3) % 1)); g.beginPath(); g.moveTo(x, my); g.lineTo(x + lean, my + up * (gap / 2 - 3)); g.stroke(); }
        }
        g.strokeStyle = color('--ink'); g.lineWidth = 2.4;
        for (const side of [-1, 1]) { g.beginPath(); for (let y = 6; y <= h - 26; y += 5) g.lineTo(z(side) + ((y / 5) % 2 < 1 ? -2 : 2), y); g.stroke(); }
      }
      g.fillStyle = color('--muted'); g.textAlign = 'center';
      g.fillText('actine', mid - s.length / 2 * scale + 20, h - 6); g.fillText('myosine', mid, h - 6); g.fillText('strie Z', mid + s.length / 2 * scale, h - 6);
      g.textAlign = 'left';
    });
  };
  slider.oninput = () => { mine.part = Number(slider.value) / 100; scrubTo(mine.part); draw(); };
  slider.oninput();
  const watch = () => draw();
  window.addEventListener('resize', watch);
  release = () => { window.removeEventListener('resize', watch); document.body.classList.remove('lab'); };
}
