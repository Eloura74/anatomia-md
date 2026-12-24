// Registre des commandes : tout ce que l'application sait faire, sous un nom cherchable.
// Une nouvelle fonctionnalite s'y declare pour apparaitre dans la palette (Ctrl + K).
import { female, switchBody } from '../body/sex.js';
import { app, PRESETS, VIEWS } from '../core/app.js';
import { $ } from '../core/dom.js';
import { setMode, inStudio } from '../body/modes.js';
import { preset } from '../body/systems.js';
import { reset } from '../body/selection.js';
import { startTour } from '../body/tours.js';
import { startQuiz } from '../body/exercise.js';
import { RENDERS, startProjection, activeViewer } from './render-mode.js';

const providers = [];
// provider() renvoie une liste de { title, group, keywords?, run }.
export const addCommands = provider => providers.push(provider);
export const allCommands = () => providers.flatMap(provider => provider());

const body = run => async () => { await setMode('body'); run(); };
const click = id => () => $(id).click();
const VIEW_NAMES = { front: 'face', back: 'dos', right: 'profil droit', left: 'profil gauche', top: 'dessus' };

export function addBaseCommands() {
  addCommands(() => [
    ...PRESETS.map((p, i) => ({ group: 'Vue', title: `Afficher : ${p.name}`, run: body(() => preset(PRESETS[i])) })),
    ...Object.entries(VIEWS).map(([id, v]) => ({
      group: 'Orientation', title: `Voir de ${VIEW_NAMES[id]}`,
      run: () => { const viewer = activeViewer(); viewer.flyTo(viewer.visibleBox(), viewer.camera.position.clone().set(...v)); },
    })),
    ...Object.entries(RENDERS).map(([id, name]) => ({ group: 'Rendu', title: `Rendu ${name.toLowerCase()}`, keywords: 'holographique futuriste', run: () => app.prefs.set('render', id) })),
    { group: 'Projection', title: 'Pyramide holographique', keywords: 'pepper projeter', run: () => startProjection('pyramid') },
    { group: 'Projection', title: 'Lunettes 3D rouge et cyan', keywords: 'anaglyphe relief stereo', run: () => startProjection('anaglyph') },
    ...app.meta.tours.map(t => ({ group: 'Visite guidée', title: t.title, run: body(() => startTour(t)) })),
    { group: 'Exercice', title: 'Localiser une structure', keywords: 'quiz', run: body(() => startQuiz('find')) },
    { group: 'Exercice', title: 'Nommer la structure montrée', keywords: 'quiz', run: body(() => startQuiz('name')) },
    ...(app.catalog?.organs || []).map(o => ({ group: 'Organe', title: o.fr, keywords: o.sub, run: () => setMode('studio', o.id) })),
    { group: 'Outil', title: 'Mesurer une distance', run: body(() => $('btn-measure').click()) },
    { group: 'Outil', title: 'Étiquettes sur le modèle', keywords: 'noms legendes', run: () => $(inStudio() ? 's-labels-btn' : 'btn-labels').click() },
    { group: 'Outil', title: 'Rotation automatique', run: () => $(inStudio() ? 's-spin' : 'btn-spin').click() },
    { group: 'Outil', title: 'Partager cette vue (lien et QR code)', run: click('btn-share') },
    { group: 'Outil', title: 'Enregistrer une image', keywords: 'capture png', run: click('btn-capture') },
    { group: 'Outil', title: 'Revenir à l’accueil', keywords: 'reinitialiser', run: body(reset) },
    { group: 'Réglage', title: 'Apparence et taille du texte', keywords: 'theme clair sombre fond', run: click('btn-look') },
    { group: 'Vue', title: female ? 'Afficher le corps masculin' : 'Afficher le corps féminin', keywords: 'femme homme sexe', run: () => switchBody(!female) },
    { group: 'Réglage', title: 'Aide, commandes et sources', run: click('btn-help') },
  ]);
}
