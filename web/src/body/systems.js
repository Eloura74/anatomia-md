// Panneau des systemes (couches) et vues predefinies.
import { app, state, LAYERS, PRESETS } from '../core/app.js';
import { $, el } from '../core/dom.js';
import { refresh, remember, frontView } from './visibility.js';
import { select } from './selection.js';
import { leaveModes } from './modes.js';

export function renderLayers() {
  const counts = new Array(LAYERS.length).fill(0);
  for (const p of app.meta.parts) if (!p.skip) counts[p.layer]++;
  $('layers').replaceChildren(...LAYERS.filter(l => counts[l.id]).map(l => {
    const mode = state.layers[l.id];
    const button = el('button', null, {
      title: 'Cliquer : visible, translucide, masqué',
      onclick: () => { leaveModes(); remember(); state.layers[l.id] = (mode + 1) % 3; state.isolated = null; refresh(); },
    });
    button.setAttribute('aria-label', `${l.name} : ${['visible', 'translucide', 'masqué'][mode]}`);
    const dot = el('i', null, { className: 'dot' });
    dot.style.setProperty('--c', l.color);
    button.append(dot, el('span', l.name), el('small', String(counts[l.id])));
    const item = el('li', null, { className: ['', 'glass', 'off'][mode] });
    item.append(button);
    return item;
  }));
  for (const [n, button] of [...$('presets').children].entries()) {
    button.classList.toggle('on', !state.isolated && PRESETS[n].layers.every((v, i) => v === state.layers[i]));
  }
}

export function preset(p) {
  leaveModes();
  remember();
  Object.assign(state, { layers: p.layers.slice(), isolated: null, hidden: new Set(), context: false, reveal: false });
  select([], null);
  $('q').value = '';
  frontView();
}

export function bindSystems() {
  $('presets').replaceChildren(...PRESETS.map(p => el('button', p.name, { onclick: () => preset(p) })));
}
