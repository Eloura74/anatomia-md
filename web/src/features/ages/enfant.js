// L'ecran du primaire : des mondes a toucher, une bulle qui parle, des jeux et un carnet. Il remplace les panneaux des grands.
import * as THREE from 'three';
import { app, state } from '../../core/app.js';
import { $, el } from '../../core/dom.js';
import { CREDIT } from '../../core/level.js';
import { read, write } from '../../core/store.js';
import { leaveModes } from '../../body/modes.js';
import { select, choose, sheetExtensions } from '../../body/selection.js';
import { refresh } from '../../body/visibility.js';
import { answer } from '../ask/answer.js';
import { onPhysiologyEnd, startPhysiology } from '../physiology/player.js';
import { quiz } from '../quiz.js';
import { canSpeak, hush, narrate, setSound, soundOn } from '../speech.js';
import { assemble, settleNow, stopWave, waveHello } from './fete.js';
import { icon, mascot } from './icons.js';
import { openAlbum } from './carnet.js';
import { bindGames, leaveGame, openGames, playing } from './jeux.js';

const KEY = 'anatomia.carnet';
export const found = () => read(KEY, {});
const FRONT = new THREE.Vector3(0.1, 0.03, 1);

// Ce que montre chaque monde : couches (0 plein, 1 verre, 2 cache) et, au besoin, seulement certaines pieces pleines.
const inside = re => part => part.layer === 2 || re.test(part.en);
const WORLDS = {
  corps: { layers: [2, 0, 0, 0, 0, 0, 0, 2] },
  os: { layers: [2, 2, 0, 2, 2, 2, 2, 2] },
  muscles: { layers: [2, 0, 0, 2, 2, 2, 2, 2] },
  coeur: { layers: [2, 2, 1, 0, 0, 2, 0, 2], keep: p => p.layer === 2 || p.layer === 3 || p.layer === 4 || /heart|ventric|atri|mitral|tricuspid|pulmonary valve|papillary|septum/.test(p.en) && p.layer === 6 },
  respirer: { layers: [2, 0, 1, 2, 2, 2, 0, 2], keep: inside(/\blung\b|trachea|bronch|^diaphragm$|thyroid cartilage/) },
  manger: { layers: [2, 2, 1, 2, 2, 2, 0, 2], keep: p => p.layer === 2 && !/tooth/.test(p.en) || /esophagus|stomach|jejunum|ileum|duodenum|colon|cecum|rectum|appendix|taenia|liver|gallbladder|pancrea|spleen|kidney|ureter|bladder/.test(p.en) && p.layer === 6 },
  cerveau: { layers: [2, 2, 1, 2, 2, 0, 0, 2], keep: p => p.layer === 5 || p.layer === 2 && /bone$|ethmoid|vomer|maxilla|mandible|concha|tooth|vertebra|atlas|axis/.test(p.en) && !/hip|hyoid|sacr/.test(p.en) || /eyeball|optic/.test(p.en), high: 1.35 },
};
let world = 'corps', spoken = null;
const play = () => app.meta.levels.primaire.play;

export function show(id, instant) {
  const { layers, keep, high } = WORLDS[id], { meta, viewer } = app;
  state.layers = layers.slice();
  state.hidden = new Set();
  state.context = state.reveal = false;
  state.isolated = keep ? new Set(meta.parts.flatMap((p, i) => (keep(p) ? [i] : []))) : null;
  state.isolatedQuiet = false;
  state.selection = new Set();
  refresh();
  // Le cadre se resserre sur ce qui est plein ; le verre autour sert de repere.
  const box = viewer.visibleBox(i => (keep || id === 'corps' ? !viewer.parts[i].ghost : true) && (!high || viewer.parts[i].box.min.y > high));
  if (keep) box.expandByScalar(0.05);
  viewer.flyTo(box, FRONT, instant);
  if (!instant && id !== 'corps') assemble();
}

function say(texts, force) {
  spoken = texts;
  if (!force && !soundOn()) return;
  $('osselet').classList.add('talking');
  narrate(texts).then(() => $('osselet')?.classList.remove('talking'));
}

// La bulle : un titre, un texte court, puis des boutons.
export function bubble({ title, text, more, films = [], back, quiet, say: extra }) {
  $('kid-title').textContent = title || '';
  $('kid-title').hidden = !title;
  $('kid-text').textContent = text;
  $('kid-more').replaceChildren(...(more || []).map(([name, words]) => el('button', name, { onclick: () => { $('kid-text').textContent = words; say([words]); } })));
  $('kid-films').replaceChildren(...films.map(id => {
    const button = el('button', null, { onclick: () => film(id) });
    button.append(icon('film'), el('span', app.meta.physiology.find(p => p.id === id).title));
    return button;
  }));
  $('kid-back').hidden = !back;
  $('kid-back').onclick = back || null;
  $('kid-bubble').scrollTop = 0;
  if (!quiet) say(extra || [title, text].filter(Boolean)); else spoken = [title, text].filter(Boolean);
}

export function enter(id, quiet) {
  stopWave();
  leaveGame();
  leaveModes();
  world = id;
  document.documentElement.dataset.world = id;
  for (const b of $('kid-worlds').children) b.setAttribute('aria-pressed', String(b.dataset.world === id));
  leaving = true;
  select([], null);
  leaving = false;
  show(id);
  const { hello, animations } = play().worlds.find(w => w.id === id);
  bubble({ text: hello, films: animations, quiet });
}
async function film(id) { hush(); stopWave(); leaveGame(); await startPhysiology(id); }

let leaving = false;
function meet(concept) {
  if (playing() || quiz.active || document.body.classList.contains('physiology') || state.tour) return;
  stopWave();
  if (!concept) { if (!leaving && !$('kid').hidden) { const w = play().worlds.find(x => x.id === world); bubble({ text: w.hello, films: w.animations, quiet: true }); } return; }
  const { card } = concept;
  if (!card) return bubble({ title: 'Oh !', text: 'Je ne connais pas encore cette partie. Touche à côté.' });
  const book = found(), first = !book[card.title];
  if (first) { book[card.title] = Date.now(); write(KEY, book); count(true); }
  bubble({ title: card.title, text: card.role, more: [['À quoi ça sert ?', card.role], ['C’est quoi ?', card.what], ...(card.fact ? [['Le sais-tu ?', card.fact]] : [])], back: () => select([], null) });
}
export const meetCard = card => { const c = app.concepts.find(x => x.card === card && x.main); if (c) { enter(home(c), true); choose(c); } };
const home = concept => { const { layer } = app.meta.parts[concept.els[0]]; return layer === 2 ? 'os' : layer === 1 && !/diaphragm/.test(concept.en) ? 'muscles' : layer === 5 ? 'cerveau' : 'corps'; };

export const total = () => app.meta.levels.primaire.cards.filter(c => app.concepts.some(x => x.card === c && x.main)).length;
function count(pop) {
  $('kid-count').textContent = `${Object.keys(found()).length} sur ${total()}`;
  if (pop) { $('kid-album').classList.remove('bounce'); void $('kid-album').offsetWidth; $('kid-album').classList.add('bounce'); }
}

function button(name, label, props) {
  const b = el('button', null, props);
  b.append(icon(name), el('span', label));
  return b;
}

export function bindKid(concepts) {
  app.concepts = concepts;
  const kid = el('div', null, { id: 'kid' }), worlds = el('nav', null, { id: 'kid-worlds' }), tools = el('div', null, { id: 'kid-tools' }), box = el('section', null, { id: 'kid-bubble' });
  worlds.setAttribute('aria-label', 'Mondes');
  for (const w of play().worlds) { const b = button(w.id, w.title, { onclick: () => enter(w.id) }); b.dataset.world = w.id; worlds.append(b); }
  const album = button('carnet', 'Mon carnet', { id: 'kid-album', onclick: () => { hush(); openAlbum(); } });
  album.append(el('small', '', { id: 'kid-count' }));
  const adult = button('adulte', 'Adulte', { id: 'kid-adult', title: 'Niveau et réglages, pour un adulte', onclick: () => $('btn-look').click() });
  tools.append(button('jouer', 'Jouer', { id: 'kid-play', onclick: () => { hush(); openGames(); } }), album, adult);
  box.setAttribute('aria-live', 'polite');
  const words = el('div', null, { className: 'words' }), acts = el('div', null, { className: 'acts' }), form = el('form', null, { id: 'kid-form', hidden: true });
  const input = el('input', null, { id: 'kid-q', type: 'text', placeholder: 'À quoi sert le cœur ?', autocomplete: 'off' });
  input.setAttribute('aria-label', 'Ta question');
  form.append(input, el('button', 'Demander', { className: 'go' }));
  form.onsubmit = e => {
    e.preventDefault();
    if (!input.value.trim()) return;
    const reply = answer(input.value);
    if (reply.concept?.card) { meetCard(reply.concept.card); return; }
    if (reply.group?.length) { enter('muscles', true); leaving = true; select(reply.group.flatMap(c => c.els), null); leaving = false; }
    bubble({ title: reply.title, text: reply.lines.map(l => l.filter(Boolean).join(' : ')).join(' ') });
  };
  const listen = button('ecouter', 'Écouter', { id: 'kid-say', onclick: () => { setSound(true); say(spoken || [$('kid-text').textContent], true); } });
  const mute = el('button', 'Couper la voix', { id: 'kid-mute', className: 'plain', onclick: () => { setSound(!soundOn()); mute.textContent = soundOn() ? 'Couper la voix' : 'Remettre la voix'; } });
  mute.textContent = soundOn() ? 'Couper la voix' : 'Remettre la voix';
  acts.append(listen, button('question', 'Question', { id: 'kid-ask', onclick: () => { form.hidden = !form.hidden; if (!form.hidden) input.focus(); } }), button('retour', 'Retour', { id: 'kid-back', hidden: true }));
  words.append(el('h2', '', { id: 'kid-title' }), el('p', '', { id: 'kid-text' }), el('div', null, { id: 'kid-more' }), el('div', null, { id: 'kid-films' }), form, acts, el('p', null, { className: 'fine' }));
  words.lastChild.append(CREDIT, ' ', mute);
  box.append(mascot(), words);
  kid.append(worlds, tools, box);
  document.body.append(kid);
  document.body.classList.add('child');
  app.viewer.canvas.addEventListener('pointerdown', () => { stopWave(); if (!playing()) settleNow(); }, true);
  // La vue occupe la place laissee par les boutons et la bulle.
  app.viewer.margin = 1.14;
  window.dispatchEvent(new Event('resize'));
  sheetExtensions.push(concept => queueMicrotask(() => meet(concept)));
  bindGames({ show, bubble, enter: () => enter(world, true) });
  quiz.onEnd(() => {});
  // Apres une animation, retour au monde d'ou l'on vient.
  onPhysiologyEnd(() => setTimeout(() => { if (!document.body.classList.contains('physiology') && !playing()) enter(world, true); }));
  count();
  if (!canSpeak()) listen.hidden = false;
}
export const greet = () => { enter('corps', true); setTimeout(() => { if (world === 'corps' && !playing() && !document.body.classList.contains('physiology')) waveHello(); }, 600); };
