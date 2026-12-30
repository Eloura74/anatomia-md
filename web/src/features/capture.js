// Image enregistree : elle porte la mention de la source exigee par la licence des modeles.
import { female, studioCredit } from '../body/sex.js';
import { app } from '../core/app.js';
import { el } from '../core/dom.js';
import { saveBlob } from '../core/save.js';
import { toast } from '../core/toast.js';
import { inStudio } from '../body/modes.js';

// Enregistre un fichier, dans l'application comme dans le navigateur.
export async function saveFile(blob, filename, done) {
  try {
    if (await saveBlob(blob, filename)) toast(done);
  } catch {
    toast('Fichier non enregistré.');
  }
}
export const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
export const creditLine = () => (inStudio()
  ? `ANATOMIA MD · ${studioCredit(app.studio.organ)}`
  : `ANATOMIA MD · ${female ? 'HuBMAP, Every Body (Solara), Andreassen et al., NLM · CC BY 4.0' : 'BodyParts3D © DBCLS, CC BY-SA 2.1 JP · Z-Anatomy, CC BY-SA 4.0'}`);

export async function saveImage(canvas) {
  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  const g = out.getContext('2d');
  // Le canevas 3D est transparent : le fond choisi est dessine dans l'image.
  const stage = (inStudio() ? app.studio.viewer : app.viewer).backdrop();
  const fill = g.createRadialGradient(out.width / 2, out.height * 0.4, 0, out.width / 2, out.height * 0.4, Math.hypot(out.width, out.height) * 0.6);
  stage.stops.forEach((color, i) => fill.addColorStop([0, 0.5, 1][i], color));
  g.fillStyle = fill;
  g.fillRect(0, 0, out.width, out.height);
  g.drawImage(canvas, 0, 0);
  const size = Math.max(11, Math.round(out.width / 110));
  g.font = `${size}px system-ui, sans-serif`;
  g.fillStyle = stage.credit;
  g.textAlign = 'right';
  g.fillText(creditLine(), out.width - size, out.height - size);
  const blob = await new Promise(done => out.toBlob(done, 'image/png'));
  return saveFile(blob, `anatomia-${stamp()}.png`, 'Image enregistrée.');
}

export function capture() {
  if (inStudio()) return app.studio.capture();
  app.viewer.render(true);
  return saveImage(app.viewer.canvas);
}
