// Petites recompenses et accueil du primaire : confettis, organes qui s'assemblent, le corps qui dit bonjour.
import * as THREE from 'three';
import { app, original } from '../../core/app.js';
import { el } from '../../core/dom.js';
import { createWalker } from '../physiology/walker.js';

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const COLORS = ['#f2b632', '#b3203f', '#1c6ea4', '#0b6f62', '#66459f', '#ad5410'];

export function confetti() {
  if (calm.matches) return;
  const canvas = el('canvas', null, { id: 'confetti' }), ratio = Math.min(2, window.devicePixelRatio || 1), w = innerWidth, h = innerHeight;
  canvas.width = w * ratio; canvas.height = h * ratio;
  document.body.append(canvas);
  const g = canvas.getContext('2d'), start = performance.now();
  const bits = Array.from({ length: 130 }, (_, i) => ({ x: w * (i % 2 ? 0.12 : 0.72) + (Math.random() - 0.5) * 60, y: h * 0.72, vx: (i % 2 ? 1 : -1) * (60 + Math.random() * 420), vy: -520 - Math.random() * 620, r: 5 + Math.random() * 7, a: Math.random() * 6, s: (Math.random() - 0.5) * 14, c: COLORS[i % COLORS.length], round: i % 3 === 0 }));
  g.scale(ratio, ratio);
  let last = start;
  const frame = now => {
    const dt = Math.min(0.04, (now - last) / 1000), age = (now - start) / 1000; last = now;
    g.clearRect(0, 0, w, h);
    g.globalAlpha = Math.max(0, Math.min(1, 3.2 - age));
    for (const b of bits) {
      b.vy += 900 * dt; b.vx *= 1 - 0.9 * dt; b.vy *= 1 - 0.5 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.s * dt;
      g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.scale(1, Math.cos(b.a * 1.7)); g.fillStyle = b.c;
      if (b.round) { g.beginPath(); g.arc(0, 0, b.r / 2, 0, 7); g.fill(); } else g.fillRect(-b.r / 2, -b.r / 3, b.r, b.r * 0.66);
      g.restore();
    }
    if (age < 3.2) requestAnimationFrame(frame); else canvas.remove();
  };
  requestAnimationFrame(frame);
}

// Les pieces pleines arrivent chacune de leur cote et se posent. Leur place finale n'est jamais changee.
export function assemble() {
  const { viewer } = app;
  // Sur un appareil lent, les pieces mettraient des secondes a se poser : elles sont deja en place.
  if (calm.matches || viewer.loading || !viewer.quality) return;
  const box = viewer.visibleBox(i => !viewer.parts[i].ghost), middle = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
  for (const item of viewer.parts) {
    if (!item || !item.mesh.visible || item.ghost || item.goal.lengthSq() > 0) continue;
    item.offset.copy(item.center).sub(middle).multiplyScalar(0.35).add(new THREE.Vector3(0, 0.02 * size, 0.05 * size));
    item.mesh.position.copy(item.offset);
  }
  viewer.invalidate();
}
// Un doigt pose pendant l'arrivee : tout se met en place aussitot, pour qu'il touche ce qu'il voit.
export function settleNow() {
  for (const item of app.viewer.parts) if (item && !item.offset.equals(item.goal)) { item.offset.copy(item.goal); item.mesh.position.copy(item.goal); }
}

// Le corps leve le bras droit et salue, une fois, a l'arrivee.
const RAD = Math.PI / 180, ease = x => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
let waving = null;
export const isWaving = () => !!waving;
export function stopWave() { const f = waving; waving = null; f?.(); }
const side = { hip: 0, knee: 0, ankle: 0, toes: 0, shoulder: 0, elbow: 0 };
function hello(t) {
  const up = ease(t / 0.9) * (1 - ease((t - 3.6) / 0.9)), swing = Math.sin(Math.max(0, t - 0.8) * 7) * up;
  return {
    right: { ...side, shoulder: 14 * RAD * up, elbow: (4 + 92 * up) * RAD, close: -0.82 * up, roll: 1.9 * up + 0.24 * swing, palm: 0.15 * swing, curl: 0.12 * up },
    left: { ...side, close: 0, roll: 0, palm: 0, curl: 0 },
    pelvis: { turn: 0, tilt: 0, list: 0 }, trunk: { turn: 0, tilt: 0, list: 0 }, // tronc et tete immobiles : l'encephale et les yeux, visibles, ne suivent pas les os
  };
}
// at : instant fige, pour les essais.
export async function waveHello(at) {
  const { viewer, meta } = app;
  if (at === undefined && calm.matches || waving) return;
  const walker = await createWalker(viewer, original(meta.parts));
  // Pendant la preparation, l'enfant a pu partir ailleurs.
  const { classList } = document.body;
  if (at === undefined && (classList.contains('physiology') || classList.contains('gaming') || document.documentElement.dataset.world !== 'corps')) return walker.release();
  let on = true, start = 0;
  waving = () => { on = false; walker.release(); };
  const frame = now => {
    if (!on) return;
    start ||= now;
    const t = at ?? (now - start) / 1000;
    walker.set(hello(t));
    if (at !== undefined) return;
    if (t < 4.6) requestAnimationFrame(frame); else stopWave();
  };
  requestAnimationFrame(frame);
}
