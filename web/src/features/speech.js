// Lecture a voix haute. Les textes de l'atlas sont enregistres a l'avance avec une voix francaise de synthese
// (voice/*.opus, voir scripts/voice/) ; un texte non enregistre passe par une voix installee sur l'appareil.
// Rien n'est envoye a un serveur : les voix hebergees en ligne sont ecartees.
import { $, el } from '../core/dom.js';
import { read, write } from '../core/store.js';
import { platform } from '../core/native.js';
import { sheetExtensions } from '../body/selection.js';
import { nameParts, voiceKey, spoken } from '../../../shared/voice-key.mjs';

const KEY = 'anatomia.voix';
// iOS ne lit l'Opus que dans son propre conteneur : l'application iPhone emporte les memes sons, reemballes.
const EXT = platform === 'ios' ? 'caf' : 'opus';
const RATES = [1, 1.25, 1.5, 0.85];
const synth = window.speechSynthesis;
const settings = { rate: 1, sound: true, ...read(KEY, {}) };
const recorded = new Set();
const listeners = [];
let turn = 0, audio = null, reading = null, url = null;

const localVoice = () => synth?.getVoices().find(v => v.lang.toLowerCase().startsWith('fr') && v.localService);
export const canSpeak = () => recorded.size > 0 || !!localVoice();
export const onVoices = fn => listeners.push(fn);
export const soundOn = () => settings.sound;
export function setSound(on) {
  settings.sound = on;
  write(KEY, settings);
  if (!on) hush();
}
export const speaking = () => reading !== null;

function highlight(node) {
  document.querySelectorAll('.reading').forEach(n => n.classList.remove('reading'));
  if (!node) return;
  node.classList.add('reading');
  node.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// Suspend ou reprend la lecture en cours. Renvoie vrai si elle est suspendue.
export { nameItems };
export function pause() {
  if (audio) { if (audio.paused) audio.play().catch(() => {}); else audio.pause(); return audio.paused; }
  if (synth?.speaking) { if (synth.paused) synth.resume(); else synth.pause(); return !!synth.paused; }
  return false;
}

export function hush() {
  turn++;
  if (audio) {
    // Le son lache son fichier avant que l'adresse disparaisse, sinon un chargement en cours echoue.
    audio.onended = audio.onerror = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }
  audio = null;
  if (url) URL.revokeObjectURL(url);
  url = null;
  synth?.cancel();
  highlight(null);
  const stopped = reading;
  reading = null;
  stopped?.(false);
}

// Pendant un enregistrement video, la voix passe aussi dans la bande son. En dehors, le son suit son chemin habituel.
let mixer = null;
function route(clip) {
  if (!mixer?.live) return;
  const source = mixer.context.createMediaElementSource(clip);
  source.connect(mixer.output); source.connect(mixer.context.destination);
}
export function voiceTrack() {
  if (!settings.sound || !recorded.size || !window.AudioContext) return null;
  mixer ||= { context: new AudioContext() };
  mixer.context.resume();
  mixer.output = mixer.context.createMediaStreamDestination();
  mixer.live = true;
  const [track] = mixer.output.stream.getAudioTracks(), stop = track.stop.bind(track);
  track.stop = () => { mixer.live = false; stop(); };
  return track;
}

// Le fichier est lu en entier puis joue : le cache hors ligne ne garde pas les lectures partielles.
async function clip(key, mine) {
  const response = await fetch(`voice/${key}.${EXT}?v=1`);
  if (!response.ok) throw new Error(`son ${response.status}`);
  // Sans type reconnu, l'iPhone refuse un son pourtant lisible.
  const blob = new Blob([await response.arrayBuffer()], { type: EXT === 'caf' ? 'audio/x-caf' : 'audio/ogg' });
  if (mine !== turn) return;
  url = URL.createObjectURL(blob);
  audio = new Audio(url);
  audio.playbackRate = settings.rate;
  route(audio);
  await new Promise((done, fail) => {
    audio.onended = done;
    audio.onerror = () => fail(new Error('son illisible'));
    audio.play().catch(fail);
  });
  URL.revokeObjectURL(url);
  url = null;
}

// Voix de l'appareil. Renvoie faux quand il n'y en a pas : rien n'a ete entendu.
function system(text, mine) {
  const voice = localVoice();
  if (!voice || mine !== turn) return Promise.resolve(false);
  return new Promise(done => {
    const words = new SpeechSynthesisUtterance(text);
    Object.assign(words, { voice, lang: voice.lang, rate: 0.95 * settings.rate, onend: () => done(true), onerror: () => done(false) });
    synth.speak(words);
  });
}

// items : textes, ou { text, node } pour surligner ce qui est lu. Renvoie vrai si tout a ete entendu jusqu'au bout.
export function narrate(items) {
  hush();
  const mine = turn;
  const list = items.map(item => (typeof item === 'string' ? { text: item } : item)).filter(item => spoken(item.text));
  if (!list.length || !canSpeak()) return Promise.resolve(false);
  return new Promise(done => {
    reading = done;
    (async () => {
      let heard = true;
      for (const { text, node } of list) {
        if (mine !== turn) return;
        highlight(node);
        const key = voiceKey(text);
        try {
          if (recorded.has(key)) await clip(key, mine);
          else heard = await system(spoken(text), mine) && heard;
        } catch {
          heard = await system(spoken(text), mine) && heard;
        }
      }
      if (mine !== turn) return;
      highlight(null);
      reading = null;
      done(heard);
    })();
  });
}

const nameItems = node => nameParts(node.dataset.fr || node.textContent).map(text => ({ text, node }));
const cardItems = () => [...nameItems($('name')), ...[...$('card').querySelectorAll('.lead, dt, dd, li')].map(node => ({ text: node.textContent, node }))];

export function bindSpeech() {
  const buttons = [['say-name', 'name'], ['say-picked', 'picked-name']];
  const rate = el('button', null, { id: 'say-rate', className: 'link', title: 'Vitesse de la voix' });
  $('say-card').after(rate);
  const update = () => {
    for (const id of ['say-card', 'say-name', 'say-picked', 'say-rate']) $(id).hidden = !canSpeak();
    rate.textContent = `Voix × ${settings.rate.toLocaleString('fr-FR')}`;
    listeners.forEach(fn => fn());
  };
  rate.onclick = () => {
    settings.rate = RATES[(RATES.indexOf(settings.rate) + 1) % RATES.length];
    write(KEY, settings);
    if (audio) audio.playbackRate = settings.rate;
    update();
  };
  // Un second appui arrete la lecture ; changer de structure aussi.
  $('say-card').onclick = async () => {
    if ($('say-card').classList.contains('on')) return hush();
    $('say-card').classList.add('on');
    $('say-pause').hidden = false;
    $('say-pause').textContent = 'Pause';
    $('say-card').textContent = 'Arrêter la lecture';
    await narrate(cardItems());
    $('say-card').classList.remove('on');
    $('say-pause').hidden = true;
    $('say-card').textContent = 'Écouter la fiche';
  };
  $('say-pause').onclick = () => { $('say-pause').textContent = pause() ? 'Reprendre' : 'Pause'; };
  for (const [id, source] of buttons) $(id).onclick = () => narrate(nameItems($(source)));
  sheetExtensions.push(() => { hush(); update(); });
  synth?.addEventListener?.('voiceschanged', update);
  update();
  // La liste des textes enregistres ; absente de la version en un seul fichier.
  if (!document.getElementById('data-atlas')) fetch('voice/index.json').then(r => (r.ok ? r.json() : null)).then(data => {
    for (const key of data?.keys || []) recorded.add(key);
    if (recorded.size) update();
  }).catch(() => {});
}
