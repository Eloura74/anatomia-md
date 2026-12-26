// Passerelles d'une fiche vers les cas cliniques, les voyages, les coupes, et le mode Focus.
// Les liens sont ecrits a la main ici : une structure n'est reliee a une scene que si la scene la montre et en parle.
import { app, state } from '../core/app.js';
import { $, el } from '../core/dom.js';
import { neighbours } from '../body/fiche.js';
import { leaveModes } from '../body/modes.js';
import { remember } from '../body/visibility.js';
import { select, sheetExtensions } from '../body/selection.js';
import { animations, startPhysiology } from './physiology/player.js';
import { showSlice, openSlices } from './slices/panel.js';

const TIES = {
  infarctus: /^wall of heart$|coronary artery|anterior descending|cardiac (atrium|vein)|^(left|right) ventricle$|interventricular/,
  avc: /common carotid|precentral|postcentral|insula|(middle|inferior) frontal gyrus|(superior|middle) temporal gyrus|supramarginal|angular gyrus/,
  fracture: /^(left|right) tibia$/,
  calcul: /kidney$|ureter$|^urinary bladder$|renal (pelvis|papilla)/,
  pneumothorax: /lung$|bronchopulmonary seg|(^| )rib( \d+)?$/,
  asthme: /bronch(us|i)|^trachea$/,
  embolie: /iliac vein$|^inferior vena cava|^pulmonary (artery|trunk|valve)$|(left|right) pulmonary artery$|^tricuspid valve$/,
  hernie: /disk of \w+ lumbar vertebra$|lumbar vertebra$/,
  ligament: /cruciate ligament|collateral ligament|^(left|right) (tibia|femur)$/,
  arthrose: /^(left|right) (tibia|femur|patella)$|articular cartilage of knee|meniscus/,
  'v-sang': /vena cava|^(ascending|descending) aorta|arch of aorta|aortic arch|pulmonary (artery|vein|trunk)|^(tricuspid|mitral|pulmonary) valve$|renal artery$/,
  'v-aliments': /^(esophagus|stomach|rectum|jejunum|jejenum|ileum)$|duodenum|colon$|^caecum$/,
  'v-urine': /kidney$|ureter$|^urinary bladder$|^urethra$/,
  'v-vue': /^eyeball$|optic (nerve|chiasm|tract|radiation)$|lateral geniculate|occipital lobe$/,
  'v-geste': /precentral gyrus$|^pons$|^medulla oblongata$|peduncle|biceps brachii$|^central canal of spinal cord$/,
};
// Une structure et ses voisines immediates, le reste efface : la structure est pleine, les voisines en verre.
export function focusOn(concept) {
  leaveModes();
  remember();
  const near = neighbours(concept, 10), els = [concept, ...near].flatMap(c => c.els);
  state.isolated = new Set(els);
  for (const i of els) { state.hidden.delete(i); if (state.layers[app.meta.parts[i].layer] !== 0) state.layers[app.meta.parts[i].layer] = 0; }
  state.reveal = false;
  state.context = true;
  select(concept.els, concept);
  const box = app.viewer.visibleBox(i => concept.set.has(i));
  app.viewer.flyTo(box.expandByScalar(Math.max(0.02, box.getSize(app.viewer.camera.position.clone()).length() * 0.22)));
}

export function bindLinks() {
  sheetExtensions.push(concept => {
    if (!concept) return;
    const known = new Map(animations().map(a => [a.id, a.title])), ids = Object.keys(TIES).filter(id => known.has(id) && TIES[id].test(concept.en));
    const button = id => el('button', known.get(id), { onclick: () => startPhysiology(id) });
    for (const [box, wanted] of [['links-cases', ids.filter(id => !id.startsWith('v-'))], ['links-trips', ids.filter(id => id.startsWith('v-'))]]) {
      $(box).replaceChildren(...wanted.map(button));
      $(`${box}-block`).hidden = !wanted.length;
    }
    $('act-spot').hidden = concept.els.length > 40 || !app.meta.near;
    $('act-slice').hidden = concept.els.length > 12;
  });
  $('act-spot').onclick = () => state.concept && focusOn(state.concept);
  $('act-slice').onclick = async () => {
    const concept = state.concept, parts = concept.els.map(i => app.meta.parts[i].mesh);
    const level = (Math.min(...parts.map(m => m.min[1])) + Math.max(...parts.map(m => m.max[1]))) / 2;
    await openSlices();
    await showSlice({ plane: 'axial', level });
  };
}
export { TIES };
