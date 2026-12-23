// Liens de vue : tout l'affichage tient dans le fragment de l'adresse, rien n'est envoye a un serveur.
import qrcode from 'qrcode-generator';

const round = n => Math.round(n * 1000) / 1000;

export function encodeCamera(viewer) {
  return [...viewer.camera.position.toArray(), ...viewer.controls.target.toArray()].map(round).join(',');
}
export function decodeCamera(viewer, text) {
  const v = String(text || '').split(',').map(Number);
  if (v.length !== 6 || !v.every(Number.isFinite)) return false;
  viewer.flight = null;
  viewer.camera.position.set(v[0], v[1], v[2]);
  viewer.controls.target.set(v[3], v[4], v[5]);
  viewer.invalidate();
  return true;
}
export const encodeView = view => new URLSearchParams(Object.entries(view).filter(([, v]) => v !== '' && v != null)).toString();
export function readView(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  return params.has('m') ? Object.fromEntries(params) : null;
}

function drawQr(canvas, text) {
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

export function showShare(view, toast) {
  const dialog = document.getElementById('share');
  const online = location.protocol === 'https:' || location.protocol === 'http:';
  const url = `${location.href.split('#')[0]}#${encodeView(view)}`;
  const input = document.getElementById('share-url');
  input.value = url;
  document.getElementById('qr').hidden = !online;
  if (online) {
    try { drawQr(document.getElementById('qr'), url); } catch { document.getElementById('qr').hidden = true; }
  }
  document.getElementById('share-note').textContent = online ? ''
    : 'Version installée : ce lien ne fonctionne que sur cet ordinateur. Utilisez la version en ligne pour partager avec une classe.';
  document.getElementById('share-copy').onclick = async () => {
    try { await navigator.clipboard.writeText(url); } catch { input.select(); document.execCommand('copy'); }
    toast('Lien copié.');
  };
  dialog.showModal();
  input.blur();
}
