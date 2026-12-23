// Prononciation du nom affiche, avec une voix francaise installee sur l'appareil.
// Les voix hebergees sur un serveur sont ecartees : aucun texte ne doit quitter la machine.
import { $ } from '../core/dom.js';
import { sheetExtensions } from '../body/selection.js';

const synth = window.speechSynthesis;
const localVoice = () => synth?.getVoices().find(v => v.lang.toLowerCase().startsWith('fr') && v.localService);

function say(text) {
  const voice = localVoice();
  if (!voice || !text) return;
  synth.cancel();
  const words = new SpeechSynthesisUtterance(text);
  Object.assign(words, { voice, lang: voice.lang, rate: 0.9 });
  synth.speak(words);
}

export function bindSpeech() {
  const buttons = [['say-name', 'name'], ['say-picked', 'picked-name']];
  const update = () => { for (const [id] of buttons) $(id).hidden = !localVoice(); };
  for (const [id, source] of buttons) $(id).onclick = () => say($(source).textContent);
  if (!synth) return update();
  synth.addEventListener?.('voiceschanged', update);
  sheetExtensions.push(update);
  update();
}
