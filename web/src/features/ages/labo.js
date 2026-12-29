// Laboratoire de l'effort : le coeur et les poumons du modele suivent les rythmes calcules.
import { app } from '../../core/app.js';
import { el } from '../../core/dom.js';
import { calmDown, startPhysiology, vital } from '../physiology/player.js';
import { setSound, soundOn } from '../speech.js';
import { airPerMinute, goal, step } from './labo-rules.js';
import { cardiacOutput, strokeVolume } from './lycee-rules.js';

const FAST = 6; // une seconde a l'ecran vaut six secondes simulees
const SPAN = 300; // secondes affichees sur les courbes
const EFFORTS = [['Repos', 0], ['Marche', 0.3], ['Course', 0.7], ['Sprint', 1]];
export const LAB = { now: null };
let run = null;

export function stopLab() {
  if (!run) return;
  run = null;
  LAB.now = null;
  calmDown();
  document.body.classList.remove('lab');
}

function curve(canvas, points, key, [low, high], color) {
  const ratio = Math.min(2, window.devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w) return;
  if (canvas.width !== Math.round(w * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
  const g = canvas.getContext('2d'), style = getComputedStyle(canvas), end = points.at(-1).t, x = t => (1 - (end - t) / SPAN) * w, y = v => h - 4 - (v - low) / (high - low) * (h - 8);
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);
  g.strokeStyle = style.getPropertyValue('--line'); g.lineWidth = 1; g.fillStyle = style.getPropertyValue('--faint'); g.font = '10px sans-serif';
  for (const v of [low, (low + high) / 2, high]) { g.beginPath(); g.moveTo(0, y(v)); g.lineTo(w, y(v)); g.stroke(); g.fillText(String(Math.round(v)), 2, Math.max(10, y(v) - 3)); }
  g.strokeStyle = color; g.lineWidth = 2.2; g.lineJoin = 'round'; g.beginPath();
  points.forEach((p, i) => (i ? g.lineTo(x(p.t), y(p[key])) : g.moveTo(x(p.t), y(p[key]))));
  g.stroke();
}

// output : ajoute le volume ejecte et le debit cardiaque (lycee).
export async function startLab(host, { output } = {}) {
  stopLab();
  await startPhysiology('vivant');
  document.body.classList.add('lab');
  const mine = run = { effort: 0, name: 'Repos', now: goal(0), t: 0, points: [{ t: 0, ...goal(0) }], rows: [], drawn: 0 };
  LAB.now = mine;
  const row = el('div', null, { className: 'seg', role: 'group' }), slider = el('input', null, { type: 'range', min: 0, max: 100, value: 0, id: 'lab-effort' });
  row.setAttribute('aria-label', 'Effort');
  slider.setAttribute('aria-label', 'Intensité de l’effort');
  const set = value => {
    mine.effort = value; slider.value = Math.round(value * 100);
    mine.name = EFFORTS.find(([, e]) => Math.abs(e - value) < 0.005)?.[0] || `Effort ${Math.round(value * 100)} %`;
    [...row.children].forEach((b, n) => { const on = EFFORTS[n][1] === value; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  };
  row.append(...EFFORTS.map(([name, e]) => el('button', name, { onclick: () => set(e) })));
  slider.oninput = () => set(Number(slider.value) / 100);
  const gauge = (name, unit, key) => { const box = el('div', null, { className: 'gauge' }), value = el('b', '', { id: `lab-${key}` }), canvas = el('canvas'); box.append(el('span', name), value, el('small', unit), canvas); return { box, value, canvas }; };
  const heart = gauge('Cœur', 'battements par minute', 'heart'), breath = gauge('Respiration', 'respirations par minute', 'breath');
  const air = el('p', '', { id: 'lab-air' }), table = el('table'), body = el('tbody');
  table.innerHTML = `<thead><tr><th>Effort</th><th>Cœur</th><th>Resp.</th><th>Air (L/min)</th>${output ? '<th>Éjecté (mL)</th>' : ''}</tr></thead>`;
  table.append(body); table.hidden = true;
  const keep = el('button', 'Noter cette mesure', { id: 'lab-note', className: 'wide', onclick: () => {
    const line = [mine.name, Math.round(mine.now.heart), Math.round(mine.now.breath), Math.round(airPerMinute(mine.now)), ...(output ? [Math.round(strokeVolume(mine.now.heart))] : [])], tr = el('tr');
    mine.rows.push(line); tr.append(...line.map(v => el('td', String(v)))); body.append(tr); table.hidden = false;
    if (body.children.length > 6) body.firstChild.remove();
  } });
  const voice = el('button', soundOn() ? 'Couper la voix' : 'Remettre la voix', { className: 'link', onclick: () => { setSound(!soundOn()); voice.textContent = soundOn() ? 'Couper la voix' : 'Remettre la voix'; } });
  host.replaceChildren(row, slider, heart.box, breath.box, air, keep, table,
    el('p', 'Simulation : valeurs arrondies pour un jeune en bonne santé, temps accéléré six fois. Chaque personne est différente.', { className: 'meta' }), voice);
  set(0);
  let last = performance.now();
  const frame = now => {
    if (run !== mine || !host.isConnected) { if (run === mine) stopLab(); return; }
    const dt = Math.min(0.25, (now - last) / 1000) * FAST;
    last = now;
    mine.t += dt;
    mine.now = step(mine.now, mine.effort, dt);
    vital.beat = 60 / mine.now.heart; vital.breath = 60 / mine.now.breath;
    vital.depth = Math.min(1.35, 0.55 + mine.now.litres * 0.4); vital.force = 0.85 + 0.45 * (mine.now.heart - 75) / 115;
    if (now - mine.drawn > 120) {
      mine.drawn = now;
      mine.points.push({ t: mine.t, ...mine.now });
      while (mine.points.length > 2 && mine.points[1].t < mine.t - SPAN) mine.points.shift();
      heart.value.textContent = Math.round(mine.now.heart); breath.value.textContent = Math.round(mine.now.breath);
      air.textContent = `Air échangé : environ ${Math.round(airPerMinute(mine.now))} litres par minute.${output ? ` Volume éjecté à chaque battement : environ ${Math.round(strokeVolume(mine.now.heart))} mL.` : ''}`;
      curve(heart.canvas, mine.points, 'heart', [60, 200], '#e0564b'); curve(breath.canvas, mine.points, 'breath', [0, 50], '#3f97d6');
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  app.viewer.invalidate();
}
