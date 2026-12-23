// Dissection progressive : un seul curseur retire les systemes du plus superficiel au plus profond.
import { state } from '../core/app.js';
import { $ } from '../core/dom.js';
import { refresh, remember } from '../body/visibility.js';
import { leaveModes, popover, setMode } from '../body/modes.js';
import { select } from '../body/selection.js';
import { addCommands } from './commands.js';

// Etats par couche [peau, muscles, squelette, arteres, veines, nerfs, organes, non classe] : 0 plein, 1 verre, 2 retire.
export const STEPS = [
  ['Corps entier', [0, 0, 0, 0, 0, 0, 0, 0]],
  ['Peau translucide', [1, 0, 0, 0, 0, 0, 0, 0]],
  ['Peau retirée : muscles', [2, 0, 0, 0, 0, 0, 0, 0]],
  ['Muscles translucides', [2, 1, 0, 0, 0, 0, 0, 0]],
  ['Muscles retirés : organes, vaisseaux, nerfs, os', [2, 2, 0, 0, 0, 0, 0, 0]],
  ['Organes translucides', [2, 2, 0, 0, 0, 0, 1, 2]],
  ['Organes retirés : vaisseaux, nerfs, os', [2, 2, 0, 0, 0, 0, 2, 2]],
  ['Système nerveux et squelette', [2, 2, 0, 2, 2, 0, 2, 2]],
  ['Squelette seul', [2, 2, 0, 2, 2, 2, 2, 2]],
];
let timer = 0;

function show(n) {
  const [name, layers] = STEPS[n];
  $('dissect').value = n;
  $('dissect-name').textContent = name;
  Object.assign(state, { layers: layers.slice(), isolated: null, context: false, reveal: false });
  state.hidden = new Set();
  refresh();
}
function stop() {
  clearInterval(timer);
  timer = 0;
  $('dissect-play').classList.remove('on');
}
function begin() {
  leaveModes();
  remember();
  select([], null);
}
function play() {
  if (timer) return stop();
  let n = Number($('dissect').value);
  if (n >= STEPS.length - 1) n = 0;
  begin();
  $('pop-dissect').hidden = false;
  show(n);
  $('dissect-play').classList.add('on');
  timer = setInterval(() => {
    if (++n >= STEPS.length || $('pop-dissect').hidden) return stop();
    show(n);
  }, 1600);
}

export function bindDissection() {
  $('dissect').max = STEPS.length - 1;
  $('btn-dissect').onclick = () => { stop(); popover('pop-dissect'); };
  $('dissect').onpointerdown = begin;
  $('dissect').oninput = e => { stop(); show(Number(e.target.value)); };
  $('dissect-play').onclick = play;
  addCommands(() => [{ group: 'Outil', title: 'Dissection progressive', keywords: 'couches peler', run: async () => { await setMode('body'); if ($('pop-dissect').hidden) popover('pop-dissect'); } }]);
}
