// Pictogrammes du primaire et mascotte, dessines pour ce projet.
import { svg } from '../../core/dom.js';

const PATHS = {
  corps: 'M24 6a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM13 22c3-3 7-4 11-4s8 1 11 4l3 9M24 18v14M13 22l-3 9M18 20v12l-2 11M30 20v12l2 11M18 32h12',
  os: 'M15 33 33 15M12 28a4.500 4.500 0 1 0 1 7 4.500 4.500 0 1 0 7 1l-8-8zM28 12a4.500 4.500 0 1 1 7 1 4.500 4.500 0 1 1 1 7l-8-8z',
  muscles: 'M8 36c-1-9 2-20 8-26l6 3-3 7c2 1 3 3 3 5 5-4 13-3 17 3 2 4 0 9-5 10-9 2-18 2-26-2zM22 25c-2 0-4 1-5 3',
  coeur: 'M24 40C12 31 7 25 7 18c0-5 4-9 9-9 3 0 6 2 8 5 2-3 5-5 8-5 5 0 9 4 9 9 0 7-5 13-17 22zM8 24h8l3-6 5 11 3-5h12',
  respirer: 'M24 6v14M24 16l-6 6M24 16l6 6M18 18c-5-2-11 7-11 17 0 5 2 7 5 6l6-3c2-1 2-3 2-5V22M30 18c5-2 11 7 11 17 0 5-2 7-5 6l-6-3c-2-1-2-3-2-5V22',
  manger: 'M24 15c-3-4-13-4-14 6-1 9 6 20 11 20 2 0 2-1 3-1s1 1 3 1c5 0 12-11 11-20-1-10-11-10-14-6zM24 15c0-5 2-8 6-9',
  cerveau: 'M23 9c-3-3-9-1-9 3-5 0-7 6-4 9-4 3-2 10 3 10 0 6 7 8 10 5V9zM25 9c3-3 9-1 9 3 5 0 7 6 4 9 4 3 2 10-3 10 0 6-7 8-10 5V9zM14 21c2-1 4 0 5 2M34 21c-2-1-4 0-5 2',
  jouer: 'M15 16h18c6 0 9 6 9 14 0 8-6 8-9 3l-2-3H17l-2 3c-3 5-9 5-9-3 0-8 3-14 9-14zM15 20v7M11.500 23.500h7M31 21v.1M35 25v.1',
  carnet: 'M12 6h22a3 3 0 0 1 3 3v30a3 3 0 0 1-3 3H12zM12 6v36M8 13h6M8 21h6M8 29h6M8 37h6M20 17c2-3 6-1 5 2 3-1 5 3 2 5l-4 4-4-4c-3-2-2-7 1-7z',
  adulte: 'M24 17a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM24 6v6M24 36v6M6 24h6M36 24h6M11 11l4.500 4.500M32.500 32.500 37 37M37 11l-4.500 4.500M15.500 32.500 11 37',
  ecouter: 'M8 19h7l9-8v26l-9-8H8zM30 18a8 8 0 0 1 0 12M35 13a15 15 0 0 1 0 22',
  film: 'M16 10v28l22-14z', retour: 'M30 10 16 24l14 14', question: 'M16 18a8 8 0 1 1 12 7c-3 2-4 3-4 6M24 38v.1',
  tourner: 'M39 24a15 15 0 1 1-5-11M40 8v9h-9', etoile: 'm24 6 5.500 12 13 1.500-9.500 9 2.500 13L24 35l-11.500 6.500 2.500-13-9.500-9 13-1.500z',
};
export function icon(name) {
  const node = svg('svg', { viewBox: '0 0 48 48', 'aria-hidden': 'true', class: 'pic' });
  node.append(svg('path', { d: PATHS[name] }));
  return node;
}

// Osselet, un petit os qui parle : personnage original de ce projet.
export function mascot() {
  const node = svg('svg', { viewBox: '0 0 96 120', 'aria-hidden': 'true', id: 'osselet' });
  const add = (name, attributes, parent = node) => { const n = svg(name, attributes); parent.append(n); return n; };
  add('path', { class: 'bone', d: 'M34 40C20 44 10 32 17 21c4-7 14-8 19-2 3-7 12-9 18-4 6-5 17-3 20 5 5 10-3 20-14 19-4 14-3 30 1 42 12-1 20 10 14 20-5 8-15 9-21 3-5 7-15 7-20 0-7 5-17 2-20-6-4-10 4-19 14-18 5-12 6-27 6-40z' });
  const eyes = add('g', { class: 'eyes' });
  for (const x of [38, 56]) { add('ellipse', { cx: x, cy: 46, rx: 4.4, ry: 5.6 }, eyes); add('circle', { cx: x + 1.4, cy: 44, r: 1.5, class: 'spark' }, eyes); }
  add('path', { class: 'mouth', d: 'M40 59q7 7 14 0' });
  for (const x of [30, 64]) add('circle', { cx: x, cy: 56, r: 3.4, class: 'cheek' });
  return node;
}
