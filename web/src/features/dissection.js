// Dissection : un curseur retire les systemes du plus superficiel au plus profond ; le scalpel retire la
// structure cliquee ; "couche visible" retire tout ce qui se presente a la camera, hors squelette.
import { app, state } from '../core/app.js';
import { $ } from '../core/dom.js';
import { label } from '../core/text.js';
import { toast } from '../core/toast.js';
import { refresh, remember, undo } from '../body/visibility.js';
import { leaveModes, onLeave, popover, setMode } from '../body/modes.js';
import { conceptOfPart } from '../body/concepts.js';
import { select } from '../body/selection.js';
import { addCommands } from './commands.js';

// Etats par couche [peau, muscles, squelette, arteres, veines, nerfs, organes, non classe, articulations, lymphatique] : 0 plein, 1 verre, 2 retire.
export const STEPS = [
  ['Corps entier', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
  ['Peau translucide', [1, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
  ['Peau retirée : muscles', [2, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
  ['Muscles translucides', [2, 1, 0, 0, 0, 0, 0, 0, 0, 0]],
  ['Muscles retirés : organes, vaisseaux, nerfs, os', [2, 2, 0, 0, 0, 0, 0, 0, 0, 0]],
  ['Organes translucides', [2, 2, 0, 0, 0, 0, 1, 2, 0, 2]],
  ['Organes retirés : vaisseaux, nerfs, os', [2, 2, 0, 0, 0, 0, 2, 2, 0, 2]],
  ['Système nerveux et squelette', [2, 2, 0, 2, 2, 0, 2, 2, 0, 2]],
  ['Squelette seul', [2, 2, 0, 2, 2, 2, 2, 2, 2, 2]],
];
let timer = 0, blade = false;
const SKELETON = 2;

const status = text => { $('dissect-status').textContent = text; };
function setBlade(on) {
  blade = on;
  $('dissect-scalpel').classList.toggle('on', on);
  $('dissect-scalpel').setAttribute('aria-pressed', String(on));
  document.body.classList.toggle('scalpel', on);
}
// Vrai tant que le scalpel est sorti : un clic sur le modele retire alors au lieu de selectionner.
export const scalpel = () => blade && !$('pop-dissect').hidden;

function strip(concepts, what) {
  if (!concepts.length) return;
  remember();
  for (const concept of concepts) for (const i of concept.els) state.hidden.add(i);
  select([], null);
  status(`Retiré : ${what}`);
}
export function cut(index) {
  const concept = conceptOfPart(index);
  strip([concept], label(concept));
}

// Une grille de rayons depuis la camera : les structures qu'ils atteignent en premier forment la couche visible.
function peel() {
  begin(false);
  const { viewer } = app, frame = viewer.canvas.getBoundingClientRect(), hits = new Map();
  const step = Math.max(5, Math.sqrt(frame.width * frame.height / 14000));
  for (let y = frame.top + step / 2; y < frame.bottom; y += step) {
    for (let x = frame.left + step / 2; x < frame.right; x += step) {
      const index = viewer.pick(x, y)?.index;
      if (index !== undefined && app.meta.parts[index].layer !== SKELETON) hits.set(index, (hits.get(index) || 0) + 1);
    }
  }
  const front = [...hits].filter(([, n]) => n >= 3).map(([index]) => index);
  if (!front.length) return toast('Plus rien à retirer sous cet angle, hors squelette.');
  strip(front.map(i => ({ els: [i] })), `${front.length} structure${front.length > 1 ? 's' : ''} au premier plan`);
}
function restore() {
  stop();
  remember();
  show(Number($('dissect').value));
  status('');
}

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
// Quitte les autres activites en gardant le panneau ouvert : le fermer ici interrompait le geste sur le curseur.
function begin(record = true) {
  stop();
  leaveModes('pop-dissect');
  if (record) remember();
  select([], null);
}
function play() {
  if (timer) return stop();
  let n = Number($('dissect').value);
  if (n >= STEPS.length - 1) n = 0;
  begin();
  show(n);
  $('dissect-play').classList.add('on');
  timer = setInterval(() => {
    if (++n >= STEPS.length || $('pop-dissect').hidden) return stop();
    show(n);
  }, 1600);
}

export function bindDissection() {
  $('dissect').max = STEPS.length - 1;
  $('btn-dissect').onclick = () => { stop(); setBlade(false); popover('pop-dissect'); };
  $('dissect-scalpel').onclick = () => {
    const on = !blade;
    if (on) begin(false);
    setBlade(on);
    status(on ? 'Cliquez une structure pour la retirer. Ce qui est translucide est traversé.' : '');
  };
  $('dissect-peel').onclick = peel;
  $('dissect-undo').onclick = () => { stop(); undo(); status(''); };
  $('dissect-restore').onclick = restore;
  onLeave(keep => { if (keep !== 'pop-dissect') setBlade(false); });
  $('dissect').onpointerdown = begin;
  $('dissect').oninput = e => { stop(); show(Number(e.target.value)); };
  $('dissect-play').onclick = play;
  addCommands(() => [{ group: 'Outil', title: 'Dissection progressive', keywords: 'couches peler', run: async () => { await setMode('body'); if ($('pop-dissect').hidden) popover('pop-dissect'); } }]);
}
