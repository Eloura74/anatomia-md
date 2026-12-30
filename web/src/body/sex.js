// Corps affiche : masculin (BodyParts3D) ou feminin (composite de trois sources issues du Visible Human Female).
// Changer de corps recharge la page : tout ce qui en depend repart proprement.
import { child } from '../core/level.js';

const KEY = 'anatomia.corps';

function stored() {
  try { return localStorage.getItem(KEY) === 'f'; } catch { return false; }
}
// En primaire, seul le corps complet est propose.
export const female = !child && stored();

export const BODY_FILES = female ? { atlas: 'atlas_f', layer: n => `f_layer${n}`, light: n => `f_lod${n}` } : { atlas: 'atlas', layer: n => `layer${n}`, light: n => `lod${n}` };
export const BODY_SOURCE = female ? 'Human Reference Atlas 2.0' : 'BodyParts3D 3.0';
// Pieces venues d'ailleurs que l'atlas (champ src de la piece) : origine, et ce qu'il faut en dire.
export const PART_SOURCES = {
  z: ['Z-Anatomy (d’après BodyParts3D)', 'Pièce de l’atlas libre Z-Anatomy, dessiné à partir du même corps que BodyParts3D, puis recalée ici sur les os (écart médian 0,3 mm). Forme en partie dessinée à la main, non relue par un professionnel de santé.'],
  ct: ['The Every Body Exhibit 0.4', 'Reconstruction automatique à partir d’un scanner, non vérifiée.'],
  and: ['Andreassen et coll. 2023', 'Muscle segmenté par une équipe de recherche, puis placé automatiquement sur ce corps : position approchée, à quelques centimètres près.'],
  mh: ['MakeHuman, corps modélisé (CC0)', 'Enveloppe pédagogique : silhouette dessinée, réglée sur la taille et les longueurs du squelette. Elle ne vient pas du même sujet et ne suit pas chaque organe ; épaisseurs et contours ne se mesurent pas.'],
  pos: ['The Every Body Exhibit 0.4, replacé', 'Reconstruit automatiquement d’un scanner, puis articulé pour tenir dans la silhouette : forme et position approchées, non vérifiées.'],
};
// Defauts connus d'une piece precise, constates par la mesure (docs/PROJECT_STATUS.md).
const PART_NOTES = female ? [
  [/^left rib ([6-9]|10|11)$/, 'Côte incomplète : son extrémité avant manque dans la source. La même côte à droite est entière.'],
  [/^right forearm bones$/, 'Contour épaissi près du coude : la source y a englobé plus que l’os. Comparez avec le côté gauche.'],
  [/^lumbar vertebra 6$/, 'Ce sujet a six vertèbres lombaires au lieu de cinq. C’est une variation réelle, signalée par les auteurs du Human Reference Atlas.'],
] : [
  [/(colic|sigmoid|ileocolic|gastroduodenal|pancreaticoduodenal|gastro-omental|hepatic|inferior mesenteric|anorectal) (arter|vein)|portal vein|marginal artery|ileocolic artery|bile duct|(colic|gastric|mesenteric|pancreatic|pyloric|c[ao]?ecal|sigmoid|ileocolic|appendicular|cystic|coeliac|splenic|gastro-omental|pancreaticoduodenal) nodes?$/, 'Tracée autour d’un tube digestif un peu différent du nôtre : sa position près de l’intestin, de l’estomac ou du foie est approchée.'],
];
export const notesOf = (parts, els) => [...new Set(els.flatMap(i => PART_NOTES.filter(([re]) => re.test(parts[i].en)).map(([, text]) => text)))];
export const BODY_CREDIT = female
  ? 'Human Reference Atlas (HuBMAP), The Every Body Exhibit (Solara Frequency Foundation), Andreassen et al. 2023, Visible Human Project (NLM), CC BY 4.0 ; enveloppe : MakeHuman, CC0'
  : 'BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 Japon ; Z-Anatomy, CC BY-SA 4.0';

// Une region vient du corps entier, les organes du Human Reference Atlas.
export const studioCredit = organ => (organ?.region ? 'BodyParts3D © DBCLS, CC BY-SA 2.1 JP ; Z-Anatomy, CC BY-SA 4.0' : 'Human Reference Atlas (HuBMAP), CC BY 4.0');

// D'ou viennent les pieces d'une structure.
export const sourcesOf = (parts, els) => [...new Set(els.map(i => PART_SOURCES[parts[i].src]?.[0] || BODY_SOURCE))].join(', ');

// Enregistre le choix puis recharge. Une adresse de classe est gardee ; sinon la vue voulue, s'il y en a une.
export function switchBody(toFemale, view = '') {
  const hash = /[#&](classe|prof)=/.test(location.hash) ? location.hash : view && `#${view}`;
  try { localStorage.setItem(KEY, toFemale ? 'f' : 'm'); } catch { return false; }
  history.replaceState(null, '', location.pathname + location.search + hash);
  location.reload();
  return true;
}

export function bindSex() {
  document.body.classList.toggle('female', female);
  for (const button of document.querySelectorAll('[data-sex]')) {
    const chosen = (button.dataset.sex === 'f') === female;
    button.classList.toggle('on', chosen);
    button.setAttribute('aria-pressed', String(chosen));
    button.onclick = () => { if (!chosen) switchBody(!female); };
  }
  if (!female) return;
  const about = document.getElementById('female-about');
  for (const button of document.querySelectorAll('[data-female-more]')) button.onclick = () => about.showModal();
  // La premiere fois, dire clairement ce que ce corps ne contient pas.
  try {
    if (!localStorage.getItem(`${KEY}.vu`)) { localStorage.setItem(`${KEY}.vu`, '1'); about.showModal(); }
  } catch { about.showModal(); }
  const set = (id, text) => { const node = document.getElementById(id); if (node) node.textContent = text; };
  set('legal', 'HuBMAP, The Every Body Exhibit, Andreassen et al., CC BY 4.0 · pédagogique, non validé médicalement');
}
