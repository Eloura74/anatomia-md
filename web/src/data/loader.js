// La version hors ligne embarque les donnees dans la page ; la version web les charge a cote.
/* global BUILD */
import { native } from '../core/native.js';

// Vrai dans l'application Windows (dossier desktop/).
export const desktop = navigator.userAgent.includes('Electron');
// Application installee, ordinateur ou telephone : pas de serveur, pas d'adresse a partager.
export const installed = desktop || native;
export const VERSION = typeof BUILD === 'undefined' ? '' : `?v=${BUILD}`;
export const embedded = name => document.getElementById('data-' + name);

function decodeBase64(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw Object.assign(new Error(`${url} : ${response.status}`), { status: response.status });
  return response;
}
export async function readJson(name) {
  const inline = embedded(name);
  return inline ? JSON.parse(inline.textContent) : (await download(`data/${name}.json${VERSION}`)).json();
}
export async function readBinary(name, url = `data/${name}.bin${VERSION}`) {
  const inline = embedded(name);
  if (inline) return decodeBase64(JSON.parse(inline.textContent).b64);
  return new Uint8Array(await (await download(url)).arrayBuffer());
}
