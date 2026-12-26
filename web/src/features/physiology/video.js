// Video d'une animation : l'image 3D, son fond, le titre, les etiquettes, la mention de la source et la voix, enregistres
// sur l'appareil pendant la lecture. Rien n'est envoye.
import { app } from '../../core/app.js';
import { $, el } from '../../core/dom.js';
import { toast } from '../../core/toast.js';
import { inStudio } from '../../body/modes.js';
import { female } from '../../body/sex.js';
import { voiceTrack } from '../speech.js';
import { clearPanel, currentTitle, playThrough } from './player.js';

const KINDS = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.640028,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
const kind = () => (window.MediaRecorder ? KINDS.find(k => MediaRecorder.isTypeSupported(k)) : null);
export const canRecord = () => !!kind() && !!HTMLCanvasElement.prototype.captureStream;
let now = null;
export const recording = () => !!now;

const credit = () => (inStudio() ? 'Human Reference Atlas (HuBMAP), CC BY 4.0' : female ? 'HuBMAP, Every Body (Solara), Andreassen et al., NLM, CC BY 4.0' : 'BodyParts3D © DBCLS, CC BY-SA 2.1 JP');

function paint({ g, out }, viewer) {
  const { canvas } = viewer, box = canvas.getBoundingClientRect(), stage = viewer.backdrop(), free = 1 - (viewer.room || 0);
  // Seule la partie libre de l'ecran est filmee : pas le panneau.
  const sw = canvas.width * free, kx = out.width / sw, ky = out.height / canvas.height,
    // Formats proches : l'image remplit le cadre ; sinon elle y tient en entier.
    k = Math.max(kx, ky) / Math.min(kx, ky) < 1.16 ? Math.max(kx, ky) : Math.min(kx, ky), w = sw * k, h = canvas.height * k, x = (out.width - w) / 2, y = (out.height - h) / 2;
  const fill = g.createRadialGradient(out.width / 2, out.height * 0.4, 0, out.width / 2, out.height * 0.4, Math.hypot(out.width, out.height) * 0.6);
  stage.stops.forEach((color, i) => fill.addColorStop([0, 0.5, 1][i], color));
  g.fillStyle = fill; g.fillRect(0, 0, out.width, out.height);
  g.drawImage(canvas, 0, 0, sw, canvas.height, x, y, w, h);
  const half = $('split-view'), px = k * canvas.width / box.width;
  if (!half.hidden) { g.fillStyle = fill; g.fillRect(x, y, w / 2, h); g.drawImage(half, x, y, w / 2, h); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + w / 2 - 1, y, 2, h); }
  // Etiquettes : relues a leur place a l'ecran.
  g.textBaseline = 'middle'; g.textAlign = 'left';
  for (const note of document.querySelectorAll('.scene-note:not([hidden])')) {
    const [line, text] = [note.firstChild, note.lastChild], r = text.getBoundingClientRect(), a = new DOMMatrix(getComputedStyle(line).transform), size = Math.round(13 * px);
    g.globalAlpha = Number(note.style.opacity) || 0;
    const from = [x + (a.e - box.left) * px, y + (a.f - box.top) * px]; g.strokeStyle = '#cfe9f5'; g.lineWidth = Math.max(1, px); g.beginPath(); g.moveTo(...from); g.lineTo(from[0] + a.a * px, from[1] + a.b * px); g.stroke();
    g.font = `${size}px system-ui, sans-serif`; const width = g.measureText(text.textContent).width + 20 * px;
    g.fillStyle = 'rgba(6,16,26,.82)'; g.beginPath(); g.roundRect(x + (r.left - box.left) * px, y + (r.top - box.top) * px, width, 27 * px, 8 * px); g.fill();
    g.fillStyle = '#eef7fb'; g.fillText(text.textContent, x + (r.left - box.left) * px + 10 * px, y + (r.top - box.top) * px + 14 * px); g.globalAlpha = 1;
  }
  const words = currentTitle(), u = out.height / 1080;
  g.fillStyle = 'rgba(4,10,18,.55)'; g.fillRect(0, out.height - 118 * u, out.width, 118 * u);
  g.fillStyle = '#5fe0cc'; g.font = `600 ${22 * u}px system-ui, sans-serif`; g.fillText(words?.title || '', 40 * u, out.height - 84 * u);
  g.fillStyle = '#f2f7fa'; g.font = `500 ${34 * u}px Georgia, serif`; g.fillText(words?.phase || '', 40 * u, out.height - 42 * u);
  g.textAlign = 'right'; g.fillStyle = 'rgba(235,243,248,.75)'; g.font = `${17 * u}px system-ui, sans-serif`;
  g.fillText('Illustration simplifiée, non relue, sans usage médical', out.width - 40 * u, out.height - 84 * u);
  g.fillText(`Anatomia MD · ${credit()}`, out.width - 40 * u, out.height - 46 * u);
}

export async function record() {
  if (now) return;
  const viewer = inStudio() ? app.studio.viewer : app.viewer, out = Object.assign(document.createElement('canvas'), { width: 1920, height: 1080 }), type = kind(), chunks = [];
  const stream = out.captureStream(30), voice = voiceTrack();
  if (voice) stream.addTrack(voice);
  const film = { g: out.getContext('2d'), out }, recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12_000_000 });
  now = { recorder, drop: false };
  recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const ended = new Promise(done => { recorder.onstop = done; });
  const button = $('physio-video'), panel = $('physio');
  button.textContent = 'Arrêter'; button.setAttribute('aria-pressed', 'true');
  const measure = () => { const r = panel.getBoundingClientRect(); viewer.room = r.width && r.width < innerWidth * 0.6 ? (innerWidth - r.left) / innerWidth : 0; };
  document.body.classList.add('filming');
  measure();
  clearPanel();
  // Apres le dessin de la vue, dans la meme image.
  let alive = true;
  const draw = () => { if (!alive) return; paint(film, viewer); requestAnimationFrame(draw); };
  requestAnimationFrame(draw);
  const mine = now;
  recorder.start(1000);
  toast('Enregistrement : laissez l’animation aller au bout, sans changer de fenêtre.');
  const whole = await Promise.race([playThrough(), ended.then(() => false)]);
  if (whole) await new Promise(done => setTimeout(done, 700));
  if (recorder.state !== 'inactive') recorder.stop();
  await ended;
  alive = false; now = null;
  voice?.stop();
  document.body.classList.remove('filming');
  viewer.room = 0;
  if (currentTitle()) clearPanel();
  button.textContent = 'Vidéo'; button.setAttribute('aria-pressed', 'false');
  if (mine.drop || !chunks.length) return toast('Enregistrement abandonné.');
  const blob = new Blob(chunks, { type }), url = URL.createObjectURL(blob), name = (currentTitle()?.title || 'animation').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  record.last = { size: blob.size, type };
  el('a', null, { href: url, download: `anatomia-${name}.${type.includes('mp4') ? 'mp4' : 'webm'}` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  toast(whole ? 'Vidéo enregistrée.' : 'Vidéo enregistrée jusqu’à l’arrêt.');
}
// drop : l'animation a ete quittee, la video n'est pas gardee.
export function stopRecording(drop) { if (!now) return; now.drop = drop; if (now.recorder.state !== 'inactive') now.recorder.stop(); }
