// Fiche imprimable (ou enregistree en PDF par la boite d'impression) : la vue 3D du moment et le texte affiche.
import { app } from '../core/app.js';
import { $, el } from '../core/dom.js';
import { inStudio } from '../body/modes.js';
import { BODY_CREDIT, studioCredit } from '../body/sex.js';
import { sheetExtensions } from '../body/selection.js';
import { addCommands } from './commands.js';
import { native } from '../core/native.js';
import { toast } from '../core/toast.js';

// Le canevas 3D est transparent : la vue est posee sur le fond sombre du rendu choisi, comme a l'ecran.
function snapshot() {
  const viewer = inStudio() ? app.studio.viewer : app.viewer;
  viewer.render(true);
  const source = viewer.canvas, width = Math.min(1400, source.width), height = Math.round(source.height * width / source.width);
  const out = el('canvas', null, { width, height }), g = out.getContext('2d');
  const stage = viewer.backdrop();
  const fill = g.createRadialGradient(width / 2, height * 0.4, 0, width / 2, height * 0.4, Math.hypot(width, height) * 0.6);
  stage.stops.forEach((color, i) => fill.addColorStop([0, 0.5, 1][i], color));
  g.fillStyle = fill;
  g.fillRect(0, 0, width, height);
  g.drawImage(source, 0, 0, width, height);
  return out.toDataURL('image/jpeg', 0.9);
}

// Copie d'un bloc affiche, sans les boutons ni les identifiants qui feraient doublon.
function copy(node) {
  const clone = node.cloneNode(true);
  clone.removeAttribute('id');
  for (const extra of clone.querySelectorAll('button, textarea, input')) extra.remove();
  for (const inner of clone.querySelectorAll('[id]')) inner.removeAttribute('id');
  return clone;
}

export function buildPrintSheet() {
  const studio = inStudio();
  const [name, latin, card] = studio ? ['picked-name', 'picked-latin', 'picked-card'] : ['name', 'latin', 'card'];
  const sheet = $('print-sheet');
  const picture = el('img', null, { alt: '', src: snapshot() });
  const nodes = [el('h1', $(name).textContent), el('p', $(latin).textContent, { className: 'latin' }), picture, copy($(card))];
  if (!studio) nodes.push(el('h2', 'Repères sur ce modèle'), copy($('measures')));
  nodes.push(el('p', `Anatomia MD · ${studio ? studioCredit(app.studio.organ) : BODY_CREDIT} · support pédagogique non validé médicalement`, { className: 'credit' }));
  sheet.replaceChildren(...nodes);
  return picture.decode().catch(() => {});
}

async function printSheet() {
  await buildPrintSheet();
  window.print();
}

export function bindPrint() {
  // Les applications mobiles n'ont pas de boite d'impression : la planche legendee en PDF la remplace.
  if (native) return;
  $('print-card').onclick = printSheet;
  $('print-picked').onclick = printSheet;
  sheetExtensions.push(concept => { $('print-card').hidden = !concept; });
  addCommands(() => [{
    group: 'Outil', title: 'Imprimer la fiche (ou l’enregistrer en PDF)', keywords: 'pdf papier cours',
    run: () => {
      const shown = inStudio() ? !$('picked').hidden : !$('sheet').hidden;
      if (shown) printSheet();
      else toast('Choisissez d’abord une structure.');
    },
  }]);
}
