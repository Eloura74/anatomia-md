// Mise en page d'une planche : figure au centre, noms de part et d'autre, traits de rappel, legende numerotee.
import { stack } from '../../engine/labels.js';

export const PAGES = {
  portrait: { width: 2480, height: 3508, points: [595.28, 841.89] },
  paysage: { width: 3508, height: 2480, points: [841.89, 595.28] },
  diapo: { width: 2560, height: 1440, points: [960, 540] },
};
const LOOKS = {
  gravure: { paper: '#f8f1e3', ink: '#2a1f18', soft: '#6d5c4b', line: 'rgba(60,42,30,.75)', serif: true },
  classic: { paper: '#ffffff', ink: '#17202b', soft: '#5b6778', line: 'rgba(30,45,65,.65)', serif: false },
};
const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif', SANS = '"Segoe UI", system-ui, -apple-system, Roboto, sans-serif';

// Cadres de la page : figure entiere, et part centrale ou se place le sujet.
export function frames(page, mode) {
  const { width: W, height: H } = PAGES[page], u = Math.min(W, H) / 100, head = 11 * u, foot = 5 * u;
  const key = mode === 'noms' ? 0 : page === 'portrait' ? 24 * u : page === 'paysage' ? 19 * u : 23 * u;
  const figure = { x: 0, y: head, width: W, height: H - head - foot - key }, side = mode === 'noms' ? (page === 'portrait' ? 0.27 : 0.25) : 0.12;
  return { W, H, u, head, foot, key, figure, inner: { x: W * side, y: 1.5 * u, width: W * (1 - side * 2), height: figure.height - 3 * u } };
}

function wrap(g, text, width, most = 3) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (g.measureText(next).width <= width || !lines.at(-1)) lines[lines.length - 1] = next;
    else lines.push(word);
  }
  if (lines.length > most) { lines.length = most; lines[most - 1] += '…'; }
  return lines;
}

// items : [{ name, x, y }], x et y de 0 a 1 dans la figure. answers : vrai pour le corrige d'une planche muette.
export function drawPlate(canvas, { page, mode, look, title, credit, picture, items, answers }) {
  const f = frames(page, mode), { W, H, u } = f, style = LOOKS[look], g = canvas.getContext('2d'), face = style.serif ? SERIF : SANS;
  canvas.width = W; canvas.height = H;
  g.fillStyle = style.paper; g.fillRect(0, 0, W, H);
  g.drawImage(picture, f.figure.x, f.figure.y, f.figure.width, f.figure.height);
  // Les bords s'effacent sous les colonnes de noms : un sujet qui deborde ne gene pas la lecture.
  if (mode === 'noms') {
    for (const [from, to] of [[0, f.inner.x], [W, W - f.inner.x]]) {
      const fade = g.createLinearGradient(from, 0, to, 0);
      fade.addColorStop(0, style.paper); fade.addColorStop(0.72, `${style.paper}e6`); fade.addColorStop(1, `${style.paper}00`);
      g.fillStyle = fade; g.fillRect(Math.min(from, to), f.figure.y, Math.abs(to - from), f.figure.height);
    }
  }
  for (const [y, h, up] of [[f.figure.y, 2.5 * u, 1], [f.figure.y + f.figure.height - 2.5 * u, 2.5 * u, 0]]) {
    const fade = g.createLinearGradient(0, y, 0, y + h);
    fade.addColorStop(up ? 0 : 1, style.paper); fade.addColorStop(up ? 1 : 0, `${style.paper}00`);
    g.fillStyle = fade; g.fillRect(0, y, W, h);
  }
  // Titre
  g.fillStyle = style.ink; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  let size = 4.4 * u;
  do { g.font = `${style.serif ? 500 : 600} ${size}px ${face}`; size *= 0.94; } while (g.measureText(title).width > W - 12 * u && size > 1.6 * u);
  g.fillText(title, 6 * u, 7 * u);
  if (mode === 'muette') { g.font = `${style.serif ? 'italic ' : ''}${2 * u}px ${face}`; g.fillStyle = style.soft; g.textAlign = 'right'; if (answers) g.fillText('Corrigé', W - 6 * u, 7 * u); g.textAlign = 'left'; }
  g.strokeStyle = style.line; g.lineWidth = 0.12 * u;
  g.beginPath(); g.moveTo(6 * u, 9 * u); g.lineTo(W - 6 * u, 9 * u); g.stroke();

  const at = items.map((item, i) => ({ ...item, n: i + 1, px: f.figure.x + item.x * f.figure.width, py: f.figure.y + item.y * f.figure.height }));
  const middle = at.map(i => i.px).sort((a, b) => a - b)[Math.floor(at.length / 2)] ?? W / 2;
  const placed = [];
  const rule = (x1, y1, x2, y2) => {
    // Halo clair sous le trait : il reste lisible sur le sombre comme sur le clair.
    for (const [color, wide] of [[`${style.paper}cc`, 0.42], [style.line, 0.13]]) { g.strokeStyle = color; g.lineWidth = wide * u; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
    g.fillStyle = style.ink; g.beginPath(); g.arc(x1, y1, 0.32 * u, 0, 7); g.fill();
  };
  for (const side of [0, 1]) {
    // Repartition equilibree des deux colonnes : la moitie la plus a gauche va a gauche.
    const mine = at.filter(i => (i.px < middle || (i.px === middle && i.n % 2 === 1)) === (side === 0));
    if (mode === 'noms') {
      const column = f.inner.x - 8 * u;
      let text = 2.05 * u, rows;
      do {
        g.font = `${text}px ${face}`;
        rows = mine.map(i => wrap(g, i.name, column));
        text *= 0.95;
      } while (rows.reduce((n, r) => n + r.length + 0.45, 0) * text * 1.22 > f.figure.height - 4 * u && text > u);
      const line = text * 1.24;
      const order = mine.map((_, k) => k).sort((a, b) => mine[a].py - mine[b].py), heights = rows.map(r => r.length * line + 0.45 * line), tops = [];
      let next = f.figure.y + 2 * u;
      for (const k of order) { tops[k] = Math.max(next, mine[k].py - heights[k] / 2); next = tops[k] + heights[k]; }
      let limit = f.figure.y + f.figure.height - 2 * u;
      for (const k of order.slice().reverse()) { tops[k] = Math.min(tops[k], limit - heights[k]); limit = tops[k]; }
      mine.forEach((item, k) => {
        const x = side ? W - f.inner.x + 2 * u : f.inner.x - 2 * u, y = tops[k] + rows[k].length * line / 2;
        rule(item.px, item.py, x + (side ? -0.8 : 0.8) * u, y);
        g.fillStyle = style.ink; g.font = `${text}px ${face}`; g.textAlign = side ? 'left' : 'right'; g.textBaseline = 'middle';
        rows[k].forEach((words, r) => g.fillText(words, x, tops[k] + (r + 0.5) * line));
        placed.push({ n: item.n, side, top: tops[k], bottom: tops[k] + rows[k].length * line });
      });
    } else {
      const box = 3.1 * u, tops = stack(mine.map(i => i.py - box / 2), box * 1.12, f.figure.y + 1.5 * u, f.figure.y + f.figure.height - 1.5 * u);
      mine.forEach((item, k) => {
        const x = side ? W - 6 * u : 6 * u, y = tops[k] + box / 2;
        rule(item.px, item.py, x + (side ? -1 : 1) * box / 2, y);
        g.fillStyle = style.paper; g.strokeStyle = style.ink; g.lineWidth = 0.14 * u;
        g.beginPath(); g.arc(x, y, box * 0.44, 0, 7); g.fill(); g.stroke();
        g.fillStyle = style.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${1.5 * u}px ${SANS}`;
        g.fillText(String(item.n), x, y + 0.08 * u);
        placed.push({ n: item.n, side, top: tops[k], bottom: tops[k] + box });
      });
    }
  }
  // Legende numerotee
  if (mode !== 'noms') {
    const top = f.figure.y + f.figure.height + u, columns = page === 'portrait' ? 3 : 5, rows = Math.ceil(at.length / columns), wide = (W - 12 * u) / columns, line = Math.min(2.7 * u, (f.key - u) / Math.max(1, rows));
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    at.forEach((item, i) => {
      const x = 6 * u + Math.floor(i / rows) * wide, y = top + (i % rows + 0.72) * line, text = Math.min(1.75 * u, line * 0.66);
      g.fillStyle = style.ink; g.font = `600 ${text}px ${SANS}`; g.fillText(`${item.n}`, x, y);
      if (mode === 'muette' && !answers) { g.strokeStyle = style.line; g.lineWidth = 0.1 * u; g.beginPath(); g.moveTo(x + 3 * u, y + 0.2 * u); g.lineTo(x + wide - 2 * u, y + 0.2 * u); g.stroke(); return; }
      let fit = text;
      do { g.font = `${fit}px ${face}`; fit *= 0.95; } while (g.measureText(item.name).width > wide - 4.5 * u && fit > 0.8 * u);
      g.fillText(item.name, x + 3 * u, y);
    });
  }
  g.fillStyle = style.soft; g.font = `${1.15 * u}px ${SANS}`; g.textBaseline = 'alphabetic';
  g.textAlign = 'left'; g.fillText('Support pédagogique, noms non relus par un professionnel de santé.', 6 * u, H - 2.2 * u);
  g.textAlign = 'right'; g.fillText(credit, W - 6 * u, H - 2.2 * u);
  return placed;
}
