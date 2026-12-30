// Contexte partage de l'application : les modules du corps entier lisent et modifient ces objets.
import { female } from '../body/sex.js';
import { school } from './level.js';
export const LAYERS = [
  { id: 0, name: 'Peau', color: '#c99a83' }, { id: 1, name: 'Muscles', color: '#c2483d' },
  { id: 2, name: 'Squelette', color: '#d9ccae' }, { id: 3, name: 'Artères', color: '#e0433b' },
  { id: 4, name: 'Veines', color: '#5a7ddb' }, { id: 5, name: 'Nerfs et encéphale', color: '#e0bd4a' },
  { id: 6, name: 'Organes', color: '#cf8a70' }, { id: 7, name: 'Non classé', color: '#8c7468' },
  { id: 8, name: 'Articulations', color: '#d8d0bd' }, { id: 9, name: 'Lymphatique', color: '#7fb069' },
];
// Etats par couche : 0 visible, 1 translucide, 2 masque.
// Corps feminin : la peau de verre dessine toujours la silhouette (les muscles du haut du corps y manquent).
const SKIN = female ? 1 : 2;
// Telephone et tablette : articulations et lymphatique restent a un appui, pour alleger la premiere vue de 650 pieces.
const EXTRA = window.matchMedia('(pointer: coarse)').matches ? 2 : 0;
export const PRESETS = [
  { name: female ? 'Transparence' : 'Écorché', layers: [SKIN, 0, 0, 0, 0, 0, 0, 0, EXTRA, EXTRA] },
  { name: 'Squelette', layers: [SKIN, 2, 0, 2, 2, 2, 2, 2, 2, 2] },
  { name: 'Organes', layers: [SKIN, 2, 1, 2, 2, 2, 0, 2, 2, 2] },
  { name: 'Vaisseaux', layers: [SKIN, 2, 1, 0, 0, 2, 2, 2, 2, 2] },
  { name: 'Nerveux', layers: [SKIN, 2, 1, 2, 2, 0, 2, 2, 2, 2] },
  // Pieces ajoutees au corps masculin : absentes du corps feminin et des niveaux scolaires.
  ...(female || school ? [] : [
    { name: 'Articulations', layers: [SKIN, 2, 0, 2, 2, 2, 2, 2, 0, 2] },
    { name: 'Lymphatique', layers: [SKIN, 2, 1, 2, 1, 2, 2, 2, 2, 0] },
  ]),
  { name: 'Radiographie', layers: [1, 2, 0, 1, 1, 2, 1, 2, 2, 2] },
  ...(school ? [] : [{ name: 'Silhouette', layers: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }]),
];
export const VIEWS = { front: [0, 0, 1], back: [0, 0, -1], right: [-1, 0, 0], left: [1, 0, 0], top: [0, 1, 0.001] };

export const initialState = () => ({
  layers: PRESETS[0].layers.slice(), hidden: new Set(), isolated: null, selection: new Set(), concept: null,
  context: false, reveal: false, isolatedQuiet: false, explode: 0, clip: { axis: 0, position: 0.5, tilt: 0.5, flip: false },
  labels: false, measure: null, tour: null, scene: null, history: [],
});
export const state = initialState();

// Les animations, les laboratoires et la comparaison ont ete ecrits et mesures sur l'atlas d'origine : ils ignorent les pieces du
// complement (champ x), dont les noms repondraient a leurs recherches. Une animation peut les demander (`extra`).
const muted = new WeakMap(), MUTE = { id: '', en: '', fr: '', cat: -1, layer: -1, mute: true };
export function original(parts) {
  if (!muted.has(parts)) muted.set(parts, parts.map(p => (p.x ? MUTE : p)));
  return muted.get(parts);
}

// Rempli au demarrage (main.js).
export const app = { meta: null, viewer: null, studio: null, catalog: null, prefs: null, account: null };
