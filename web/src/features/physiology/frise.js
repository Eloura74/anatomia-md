// Frise d'activite : une ligne par groupe de muscles, une bande quand il travaille, un curseur a l'instant montre.
import { ROWS } from './gait-rules.js';

export function drawFrieze(canvas, id, t, width) {
  const rows = ROWS[id], ratio = Math.min(2, window.devicePixelRatio || 1), w = width || canvas.clientWidth, line = 15, h = rows.length * line + 4;
  if (!w) return;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); canvas.style.height = `${h}px`; }
  const g = canvas.getContext('2d'), style = getComputedStyle(canvas), left = Math.min(132, w * 0.42), span = w - left, x = p => left + p / 100 * span;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);
  g.font = '11px "Segoe UI", system-ui, sans-serif'; g.textBaseline = 'middle';
  const now = t * 100;
  rows.forEach(({ label, spans }, n) => {
    const y = n * line + line / 2 + 2, on = spans.some(([a, b]) => now >= a && now <= b);
    g.fillStyle = style.getPropertyValue('--line'); g.fillRect(left, y - 3.5, span, 7);
    g.fillStyle = on ? '#ff9a3c' : 'rgba(255,154,60,.42)';
    for (const [a, b] of spans) g.fillRect(x(a), y - 3.5, Math.max(1, x(b) - x(a)), 7);
    g.fillStyle = style.getPropertyValue(on ? '--ink' : '--muted');
    g.fillText(label, 0, y, left - 8);
  });
  g.fillStyle = style.getPropertyValue('--ink'); g.fillRect(x(now) - 0.75, 0, 1.5, h);
}
