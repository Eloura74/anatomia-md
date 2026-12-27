// Placement des noms sur deux colonnes, de part et d'autre du modele, sans recouvrement.
import { el, svg } from '../core/dom.js';

export function stack(wanted, height, top, bottom) {
  const order = wanted.map((_, i) => i).sort((a, b) => wanted[a] - wanted[b]);
  const out = new Array(wanted.length);
  let next = top;
  for (const i of order) { out[i] = Math.max(wanted[i], next); next = out[i] + height; }
  let limit = bottom;
  for (const i of order.slice().reverse()) { out[i] = Math.max(top, Math.min(out[i], limit - height)); limit = out[i]; }
  return out;
}

export function drawLabels({ viewer, items, lines, box, low, high, top, bottom, gap }) {
  lines.replaceChildren();
  box.replaceChildren();
  if (!items.length) return;
  const placed = items.map(l => ({ ...l, at: viewer.project(l.point) })).filter(l => l.at.front);
  const xs = placed.map(l => l.at.x);
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  for (const side of [0, 1]) {
    const members = placed.filter(l => (l.at.x < mean) === (side === 0));
    const rows = stack(members.map(l => l.at.y - 9), 23, top, bottom);
    members.forEach((l, k) => {
      const span = el('span', l.name);
      box.append(span);
      const w = span.offsetWidth;
      const ideal = side === 0 ? Math.min(...xs) - gap - w : Math.max(...xs) + gap;
      const x = Math.max(low, Math.min(ideal, high - w));
      span.style.left = `${x}px`;
      span.style.top = `${rows[k]}px`;
      lines.append(svg('line', { x1: l.at.x, y1: l.at.y, x2: side === 0 ? x + w + 2 : x - 2, y2: rows[k] + 10 }));
    });
  }
}
