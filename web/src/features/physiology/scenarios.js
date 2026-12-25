// Ce que fait chaque animation : quelles pieces, quelle lueur, quel mouvement, phase par phase.
// Les textes et les sources sont dans content/lexique/physiologie_fr.txt (memes identifiants).
// Tout est illustratif : durees, amplitudes et trajets sont simplifies.

import { female } from '../../body/sex.js';
import { JOINTS, shownDuring, acting, framing } from './motion.js';

const en = re => part => re.test(part.en);
const id = re => part => re.test(part.id);
const layer = (...wanted) => part => wanted.includes(part.layer);
const both = (a, b) => part => a(part) && b(part);
const not = a => part => !a(part);

// Couleurs en espace lineaire (celui du shader) : plus saturees ici qu'a l'ecran.
const RED = [1, 0.04, 0.02], BLUE = [0.02, 0.14, 1], OPEN = [0.01, 1, 0.16], CLOSED = [1, 0.17, 0], ACTIVE = [1, 0.4, 0.02];
const LIT = [0, 0.7, 0.5], BILE = [0.5, 0.75, 0.01]; // tranchent sur les teintes des organes
const glow = (color, strength) => ({ glow: [...color, strength] });

// ---- Cycle cardiaque (atelier du coeur)
const atria = id(/cardiac_atrium/), ventricles = id(/heart_(left|right)_ventricle|interventricular_septum/);
const avValves = id(/mitral_valve|tricuspid_valve/), outValves = id(/aortic_valve|pulmonary_valve/);
const inflow = id(/vena_cava|M_pulmonary_vein|coronary_sinus/);
const outflow = id(/aorta|aortic_arch|pulmonary_trunk|pulmonary_artery|brachiocephalic_artery|common_carotid|subclavian/);
const squeeze = (s, strength) => ({ scale: [s, s, s], ...glow(ACTIVE, strength) });
const av = open => [avValves, glow(open ? OPEN : CLOSED, 1.6)];
const out = open => [outValves, glow(open ? OPEN : CLOSED, 1.6)];
const css = color => `rgb(${color.map(v => Math.round(255 * v ** (1 / 2.2))).join(' ')})`;
// Les parois sont rendues translucides pour laisser voir les valves.
const walls = part => atria(part) || ventricles(part);

// ---- Circulation, respiration, digestion (corps entier)
const heart = en(/^wall of heart$|^pulmonary valve$/);
const lungs = en(/lobe of .*lung$|^middle lobe of lung$/);
const airways = en(/^trachea$|^bronchus$/);
const organs = both(layer(6), not(part => heart(part) || lungs(part) || airways(part)));
const arteries = both(layer(3), not(en(/pulmonary/))), veins = both(layer(4), not(en(/pulmonary/)));
const pulmonaryArtery = both(layer(3), en(/pulmonary/)), pulmonaryVein = both(layer(4), en(/pulmonary/));

const diaphragm = en(/^diaphragm$/), intercostals = en(/intercostal muscle$/);
const ribs = en(/ rib$|costal cartilage$/), sternum = en(/sternum$|xiphoid|manubrium/);
// Les cotes s'ecartent de l'axe du thorax.
const spreadRibs = center => [center.x * 0.07, 0.008, Math.max(0, center.z + 0.02) * 0.09];
const inhaled = [
  [diaphragm, { shift: [0, -0.022, 0], scale: [1.03, 0.86, 1.03], ...glow(ACTIVE, 0.7) }],
  [intercostals, { shift: [0, 0.006, 0.003], scale: [1.06, 1, 1.07], ...glow(ACTIVE, 0.45) }],
  [ribs, { shift: spreadRibs }],
  [sternum, { shift: [0, 0.009, 0.008] }],
  [lungs, { scale: [1.09, 1.1, 1.12], shift: [0, -0.008, 0], ...glow([0.45, 0.8, 1], 0.45) }],
];

const teeth = en(/ tooth$|^gingiva$/), esophagus = en(/^esophagus$/), stomach = en(/^stomach$/);
// Le corps feminin decoupe ses organes autrement (quatre parties du duodenum, segments du colon) et n'a pas de dents.
const duodenum = en(/^duodenum( |$)/), glands = en(female ? /liver|gallbladder|pancrea/ : /^liver$|^gallbladder$|^pancreas$/);
const smallBowel = en(/^jejunum$|^ileum( terminal)?$/), colon = en(female ? /colon|caecum|appendix/ : /^colon$/), rectum = en(/^rectum$/);
const tract = part => [teeth, esophagus, stomach, duodenum, glands, smallBowel, colon, rectum].some(test => test(part));
const lit = (test, extra = {}) => [test, { alpha: 1, ...glow(LIT, 1.6), ...extra }];

// ---- Mouvements articulaires : le muscle qui agit s'allume, son antagoniste passe au bleu.
const RELAXED = [0.03, 0.2, 0.9];
function movement(id) {
  const joint = JOINTS[id], working = acting(id, 'flexor'), opposite = acting(id, 'extensor');
  const [first, second] = Object.keys(joint.phases);
  const lit = (test, strength = 0.9) => [test, glow(ACTIVE, strength)];
  const dim = test => [test, glow(RELAXED, 0.55)];
  return {
    motion: id,
    show: shownDuring(id),
    frame: framing(id),
    view: joint.view,
    base: [],
    legend: [[css(ACTIVE), 'muscle qui agit'], [css(RELAXED), 'muscle opposé']],
    phases: { [first]: [lit(working), dim(opposite)], [second]: [lit(opposite), dim(working)] },
  };
}

// show : 'solid' | 'ghost' | false, pour le corps entier.
export const SCENARIOS = {
  coeur: {
    organ: 'coeur',
    wave: { around: id(/_valve$/), frequency: 260 },
    base: [[walls, { alpha: 0.3 }], [outflow, { alpha: 0.45 }], [inflow, { alpha: 0.7 }]],
    legend: [[css(OPEN), 'valve ouverte'], [css(CLOSED), 'valve fermée']],
    phases: {
      remplissage: [av(true), out(false), [inflow, { flow: -1 }]],
      atriale: [av(true), out(false), [inflow, { flow: -0.5 }], [atria, squeeze(0.9, 0.55)]],
      isovolumique: [av(false), out(false), [ventricles, squeeze(0.97, 0.4)]],
      ejection: [av(false), out(true), [ventricles, squeeze(0.9, 0.6)], [outflow, { flow: 1 }]],
      relaxation: [av(false), out(false), [ventricles, glow(ACTIVE, 0.12)]],
    },
    trace: { remplissage: [0, 0.44], atriale: [0.44, 0.56], isovolumique: [0.56, 0.62], ejection: [0.62, 0.9], relaxation: [0.9, 1] },
  },
  circulation: {
    // Les organes en verre s'additionnaient en une masse opaque : seul le squelette sert de repere.
    show: part => (heart(part) || part.layer === 3 || part.layer === 4 ? 'solid' : part.layer === 2 ? 'ghost' : false),
    legend: [[css(RED), 'sang riche en oxygène'], [css(BLUE), 'sang pauvre en oxygène']],
    wave: { around: en(/^wall of heart$/), frequency: 75 },
    // Dans les poumons les couleurs s'inversent : l'artere pulmonaire porte le sang pauvre en oxygene.
    base: [[pulmonaryArtery, { alpha: 0.2, ...glow(BLUE, 1.6) }], [pulmonaryVein, { alpha: 0.2, ...glow(RED, 1.6) }]],
    phases: {
      arteres: [[heart, glow(RED, 0.6)], [arteries, { flow: 1, ...glow(RED, 1.1) }], [veins, { alpha: 0.18 }]],
      tissus: [[arteries, { flow: 1, ...glow(RED, 0.7) }], [veins, { flow: -1, ...glow(BLUE, 0.7) }], [organs, { solid: true, alpha: 0.13, ...glow(ACTIVE, 0.25) }]],
      veines: [[heart, glow(BLUE, 0.6)], [veins, { flow: -1, ...glow(BLUE, 1.1) }], [arteries, { alpha: 0.18 }]],
      aller: [[pulmonaryArtery, { flow: 1, alpha: 1, ...glow(BLUE, 1.8) }], [heart, glow(BLUE, 0.5)], [lungs, { solid: true, alpha: 0.2 }], [part => arteries(part) || veins(part), { alpha: 0.15 }]],
      retour: [[pulmonaryVein, { flow: -1, alpha: 1, ...glow(RED, 1.8) }], [heart, glow(RED, 0.5)], [lungs, { solid: true, alpha: 0.2 }], [part => arteries(part) || veins(part), { alpha: 0.15 }]],
    },
    frame: part => heart(part) || part.layer === 3 || part.layer === 4,
  },
  respiration: {
    show: part => ([diaphragm, intercostals, ribs, sternum, lungs, airways].some(test => test(part)) ? 'solid' : part.layer === 2 ? 'ghost' : false),
    base: [[intercostals, { alpha: 0.4 }], [ribs, { alpha: 0.6 }], [lungs, { alpha: 0.8 }]],
    phases: { inspiration: inhaled, suivi: inhaled, expiration: [] },
    frame: part => lungs(part) || diaphragm(part) || airways(part),
  },
  digestion: {
    show: part => (tract(part) ? 'solid' : part.layer === 2 ? 'ghost' : false),
    wave: { around: female ? esophagus : teeth, frequency: 80 },
    base: [[tract, { alpha: 0.2 }]],
    phases: {
      bouche: [lit(teeth)],
      oesophage: [lit(esophagus, { flow: 1 })],
      estomac: [lit(stomach, { pulse: 0.035 })],
      duodenum: [lit(duodenum, { flow: 1 }), [glands, { alpha: 0.6, ...glow(BILE, 0.8) }]],
      grele: [lit(smallBowel, { flow: 1, pulse: 0.012 })],
      colon: [lit(colon, { flow: 1 })],
      rectum: [lit(rectum)],
    },
    frame: tract,
  },
  // Coeur et respiration ensemble, en continu. Rythmes choisis pour la lecture, pas mesures.
  vivant: {
    live: true,
    show: part => (heart(part) || [diaphragm, intercostals, ribs, sternum, lungs, airways].some(test => test(part))
      || part.layer === 3 || part.layer === 4 ? 'solid' : part.layer === 2 ? 'ghost' : false),
    base: [[intercostals, { alpha: 0.08 }], [ribs, { alpha: 0.22 }], [sternum, { alpha: 0.22 }], [lungs, { alpha: 0.16 }], [diaphragm, { alpha: 0.5 }]],
    view: [0.42, 0.06, 1],
    breathing: inhaled,
    beating: heart,
    legend: [[css(RED), 'sang riche en oxygène'], [css(BLUE), 'sang pauvre en oxygène']],
    wave: { around: en(/^wall of heart$/), frequency: 75 },
    phases: {
      ensemble: [[arteries, { flow: 1, ...glow(RED, 0.8) }], [veins, { flow: -1, ...glow(BLUE, 0.8) }],
        [pulmonaryArtery, { flow: 1, ...glow(BLUE, 1) }], [pulmonaryVein, { flow: -1, ...glow(RED, 1) }], [heart, glow(RED, 0.45)]],
    },
    frame: part => lungs(part) || diaphragm(part) || heart(part),
  },
  ...Object.fromEntries(Object.keys(JOINTS).map(id => [id, movement(id)])),
};
