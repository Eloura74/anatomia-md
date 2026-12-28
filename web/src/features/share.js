// Liens de vue : tout l'affichage tient dans le fragment de l'adresse, rien n'est envoye a un serveur.
import qrcode from 'qrcode-generator';
import { installed } from '../data/loader.js';

const round = n => Math.round(n * 1000) / 1000;

export function encodeCamera(viewer) {
  return [...viewer.camera.position.toArray(), ...viewer.controls.target.toArray()].map(round).join(',');
}
export function decodeCamera(viewer, text, smooth) {
  const v = String(text || '').split(',').map(Number);
  if (v.length !== 6 || !v.every(Number.isFinite)) return false;
  viewer.flyToPose(v.slice(0, 3), v.slice(3), smooth ? 900 : 0);
  return true;
}
export const encodeView = view => new URLSearchParams(Object.entries(view).filter(([, v]) => v !== '' && v != null)).toString();
export function readView(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  return params.has('m') ? Object.fromEntries(params) : null;
}

export function drawQr(canvas, text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount(), size = canvas.width, cell = Math.floor((size - 24) / count), pad = Math.floor((size - cell * count) / 2);
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, size, size);
  g.fillStyle = '#000';
  for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) if (qr.isDark(y, x)) g.fillRect(pad + x * cell, pad + y * cell, cell, cell);
}

export function showShare(view, toast, description) {
  const dialog = document.getElementById('share');
  const online = !installed && (location.protocol === 'https:' || location.protocol === 'http:');
  const url = `${location.href.split('#')[0]}#${encodeView(view)}`;
  const input = document.getElementById('share-url');
  input.value = url;
  const about = document.getElementById('share-about');
  about.dataset.default ||= about.textContent;
  about.textContent = description || about.dataset.default;
  // Au-dela d'environ 1500 caracteres, un QR code devient illisible a l'ecran.
  const scannable = online && url.length <= 1500;
  document.getElementById('qr').hidden = !scannable;
  if (scannable) {
    try { drawQr(document.getElementById('qr'), url); } catch { document.getElementById('qr').hidden = true; }
  }
  document.getElementById('share-note').textContent = !online
    ? 'Version installée : ce lien ne fonctionne que sur cet appareil. Utilisez la version en ligne pour partager avec une classe.'
    : scannable ? '' : 'Lien trop long pour un QR code : copiez-le ou exportez le cours en fichier.';
  document.getElementById('share-copy').onclick = async () => {
    try { await navigator.clipboard.writeText(url); } catch { input.select(); document.execCommand('copy'); }
    toast('Lien copié.');
  };
  dialog.showModal();
  input.blur();
}
