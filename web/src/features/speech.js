// Prononciation du nom affiche, avec une voix francaise installee sur l'appareil.
// Les voix hebergees sur un serveur sont ecartees : aucun texte ne doit quitter la machine.
import { $ } from '../core/dom.js';
import { sheetExtensions } from '../body/selection.js';

const synth = window.speechSynthesis;
const localVoice = () => synth?.getVoices().find(v => v.lang.toLowerCase().startsWith('fr') && v.localService);

// Phrase par phrase : certaines voix coupent les textes longs.
function say(...texts) {
  const voice = localVoice();
  if (!voice) return;
  synth.cancel();
  for (const text of texts.filter(Boolean)) {
    const words = new SpeechSynthesisUtterance(text);
    Object.assign(words, { voice, lang: voice.lang, rate: 0.9 });
    synth.speak(words);
  }
}

const cardTexts = () => [$('name').textContent, ...[...$('card').querySelectorAll('.lead, dt, dd, li')].map(n => n.textContent)];

export function bindSpeech() {
  const buttons = [['say-name', 'name'], ['say-picked', 'picked-name']];
  const update = () => { for (const [id] of [...buttons, ['say-card']]) $(id).hidden = !localVoice(); };
  // Un second appui arrete la lecture ; changer de structure aussi.
  $('say-card').onclick = () => (synth.speaking ? synth.cancel() : say(...cardTexts()));
  for (const [id, source] of buttons) $(id).onclick = () => say($(source).textContent);
  if (!synth) return update();
  synth.addEventListener?.('voiceschanged', update);
  sheetExtensions.push(() => { synth.cancel(); update(); });
  update();
}
