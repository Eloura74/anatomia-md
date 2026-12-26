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
// Le corps feminin decoupe le coeur, les poumons et les bronches en pieces plus fines : la categorie les reunit.
const cat = (...wanted) => part => wanted.includes(part.cat);
const heart = female ? cat(9) : en(/^wall of heart$|^pulmonary valve$/);
const lungs = female ? cat(11) : en(/lobe of .*lung$|^middle lobe of lung$/);
const airways = female ? both(layer(6), both(en(/trache|bronch/), not(cat(11)))) : en(/^trachea$|^bronchus$/);
const organs = both(layer(6), not(part => heart(part) || lungs(part) || airways(part)));
const arteries = both(layer(3), not(en(/pulmonary/))), veins = both(layer(4), not(en(/pulmonary/)));
const pulmonaryArtery = both(layer(3), en(/pulmonary/)), pulmonaryVein = both(layer(4), en(/pulmonary/));

// Air dans les voies respiratoires : du haut de la trachee vers les bronches, ou l'inverse.
const AIR = [0.25, 0.8, 1];
const air = direction => ({ flow: direction, alpha: 0.45, from: 'top', ...glow(AIR, 0.7) });
const CAECUM = [-0.08, 0.87, 0.12]; // jonction de l'ileon et du colon, dans ce modele

const diaphragm = en(/^diaphragm$/), intercostals = en(/intercostal muscle$/);
const ribs = en(/ rib( \d+)?$|costal cartilages?$/), sternum = en(/sternum$|xiphoid|manubrium/);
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

const EGG = [1, 0.62, 0.12];
const URINE = [1, 0.72, 0.08], SIGNAL = [0.2, 1, 0.75];
const kidneys = female ? cat(12) : en(/^(left|right) kidney$/), renalArteries = en(/renal artery$/), renalVeins = en(/renal vein$/), ureters = en(/ureter$/);
const bladder = en(female ? /urinary bladder/ : /^urinary bladder$/), urethra = en(/^urethra$/), greatVessels = en(/^descending aorta|^inferior vena cava/);
const eyes = en(/^eyeball$/), opticNerves = en(/optic nerve$/), chiasm = en(/^optic chiasm$/), opticTracts = en(/optic tract$/);
const geniculate = en(/lateral geniculate body$/), occipital = en(/occipital lobe$/);

// ---- Mouvements articulaires : le muscle qui agit s'allume, son antagoniste passe au bleu.
const RELAXED = [0.03, 0.2, 0.9];
function movement(id) {
  const joint = JOINTS[id];
  const lit = (test, strength = 0.9) => [test, glow(ACTIVE, strength)];
  const dim = test => [test, glow(RELAXED, 0.55)];
  return {
    motion: id,
    show: shownDuring(id),
    frame: framing(id),
    view: joint.view,
    space: joint.space,
    base: [],
    legend: [[css(ACTIVE), 'muscle qui agit'], [css(RELAXED), 'muscle opposé']],
    phases: Object.fromEntries(Object.keys(joint.phases).map(phase => { const [working, opposite] = acting(id, phase); return [phase, [lit(working), dim(opposite)]]; })),
  };
}

const skin = en(/^skin$/), brain = part => part.layer === 5 && !hollow(part);
const skeleton = part => (part.layer === 2 ? 'solid' : false);
// Cavites et enveloppes : pleines, elles cacheraient le reste.
const hollow = both(layer(5), en(/ventricle$|aqueduct|central canal|interventricular foramen|interpeduncular fossa|dura mater|optic nerve$/));
const area = (test, extra = {}) => [test, { alpha: 1, ...glow(ACTIVE, 1.8), ...extra }];
const genital = both(layer(6), en(/ovar|\buter|fallopian|cervix|cervicovaginal|vagina|mesovarium|fibria/));
const inGenital = re => both(genital, en(re));


// ---- Vaisseaux d'un organe : seuls ceux qui existent dans le modele affiche.
const any = (...tests) => part => tests.some(test => test(part));
const reads = re => part => (part.layer === 3 || part.layer === 4) && re.test(part.en);
const liver = female ? cat(10) : en(/^liver$/), spleenPart = female ? cat(13) : en(/^spleen$/);
const bowel = part => smallBowel(part) || colon(part) || /^jejenum$/.test(part.en);
const supply = (organ, vessels, view = [0.2, 0.08, 1]) => ({ organ, vessels, view });
export const SUPPLY = {
  coeur: supply(heart, reads(/coronary|cardiac vein|circumflex|anterior descending|marginal (branch|artery|vein)$|interventricular|posterior (descending|left ventricular|veins? of left)|diagonal branch|oblique vein/), [0.35, 0.1, 1]),
  poumons: supply(lungs, reads(/pulmonary/)),
  tete: supply(brain, reads(/common carotid|internal jugular|brachiocephalic/), [0.5, 0.1, 1]),
  foie: supply(liver, reads(/celiac|hepatic|portal vein/)),
  rate: supply(spleenPart, reads(/celiac|splenic/)),
  estomac: supply(stomach, reads(/celiac|left gastric|splenic artery|common hepatic/)),
  intestin: supply(bowel, reads(/mesenteric|colic|sigmoid|superior rectal|Drummond/)),
  reins: supply(kidneys, reads(/renal|^descending aorta|inferior vena cava/)),
  uterus: supply(part => genital(part), reads(/uterine|internal iliac|(left|right) iliac/), [0.25, 0.2, 1]),
};
const legendSupply = [[css(RED), 'artères'], [css(BLUE), 'veines']];
// Dans les poumons les couleurs s'inversent.
const lightVessels = vessels => [
  [part => vessels(part) && part.layer === 3 && !pulmonaryArtery(part), { flow: 1, ...glow(RED, 1) }], [part => vessels(part) && part.layer === 4 && !pulmonaryVein(part), { flow: -1, ...glow(BLUE, 1) }],
  [part => vessels(part) && pulmonaryArtery(part), { flow: 1, ...glow(BLUE, 1.2) }], [part => vessels(part) && pulmonaryVein(part), { flow: -1, ...glow(RED, 1.2) }]];

// ---- Cas cliniques
const coronary = part => part.layer === 3 && SUPPLY.coeur.vessels(part);
const lad = en(/^anterior interventricular branch of left coronary artery$|^set of interventricular septal branches of left|^left anterior descending artery$|^diagonal branch/);
const cardiacWall = female ? both(cat(9), en(/ventricle$|atri|septum|appendage/)) : en(/^wall of heart$/);
// Le cote est lu dans le nom francais : il est corrige la ou la source inversait gauche et droite.
const onLeft = part => /gauche/.test(part.fr || ''), rightSide = part => /droite?\b/.test(part.fr || '');
const sylvian = part => part.layer === 5 && onLeft(part) && /precentral|postcentral|middle frontal|inferior frontal|superior temporal|middle temporal|transverse temporal|supramarginal|angular gyrus|insula|operculum/.test(part.en);
const strokeCore = part => sylvian(part) && /precentral|postcentral|insula|operculum/.test(part.en);
const arm = part => rightSide(part) && (part.layer === 1 || part.layer === 2) && /biceps brachii|triceps brachii|brachialis|brachioradialis|deltoid|flexor (carpi|digitorum (profundus|superficialis)|pollicis longus)|extensor (carpi|digiti minimi|pollicis|indicis)|extensor digitorum$|pronator|supinator|humerus|radius$|ulna$|forearm bones|hand bones/.test(part.en) && !/ of foot/.test(part.en);
const smile = part => rightSide(part) && part.layer === 1 && /zygomatic|levator (labii|anguli)|depressor (labii|anguli)|buccinator|risorius/.test(part.en);
const HURT = [0.32, 0.05, 1], DEAD = [0.09, 0.05, 0.09];
const legBones = en(/^right (tibia|fibula|patella|talus)$/), leg = part => legBones(part) || (part.layer === 2 && /^right (femur|calcaneus|foot bones)$|^right .*(metatarsal|cuneiform|navicular|cuboid)/.test(part.en));
const rightUrinary = part => (kidneys(part) || ureters(part)) && /right/.test(part.en);
const urineFlow = [part => ureters(part) && /right/.test(part.en), { flow: 1, alpha: 0.5, from: 'top', ...glow(URINE, 0.9) }];

// ---- Deglutition
const hyoid = en(/^hyoid bone$/), thyroid = en(/^thyroid cartilage$/), trachea = en(/^trachea$/);
const lifters = en(/(geniohyoid|mylohyoid|stylohyoid)$|digastric$/), thyrohyoid = en(/thyrohyoid$/), lowerers = en(/(sternohyoid|omohyoid|sternothyroid)$/);
const chewers = en(/masseter$|temporalis$|pterygoid$/), mandible = en(/^mandible$/);
const RISE = [0, 0.013, 0.008];

// show : 'solid' | 'ghost' | false, pour le corps entier.
export const SCENARIOS = {
  // Un film : un systeme apres l'autre, dans l'enveloppe du corps. Chaque plan a ses pieces et son cadre.
  voyage: {
    film: true,
    beating: heart,
    show: skeleton,
    wave: { around: heart, frequency: 75 },
    base: [],
    legend: [[css(RED), 'artères'], [css(BLUE), 'veines']],
    shots: {
      enveloppe: { show: () => false, frame: skin, view: [0.5, 0.06, 1] },
      squelette: { show: skeleton, frame: part => part.layer === 2, view: [-0.75, 0.12, 1] },
      coeur: { show: part => (heart(part) || part.layer === 3 || part.layer === 4 ? 'solid' : ribs(part) || sternum(part) ? 'ghost' : false), frame: part => heart(part) || lungs(part), view: [0.35, 0.05, 1] },
      souffle: { show: part => (lungs(part) || airways(part) || heart(part) ? 'solid' : ribs(part) || sternum(part) ? 'ghost' : false), frame: lungs, view: [-0.5, 0.12, 1] },
      digestion: { show: part => (tract(part) && !teeth(part) ? 'solid' : part.layer === 2 ? 'ghost' : false), frame: part => tract(part) && !teeth(part) && !esophagus(part), view: [0.4, 0.1, 1] },
      cerveau: { show: part => (brain(part) ? 'solid' : /skull|cranium|frontal bone|parietal bone|occipital bone|temporal bone/.test(part.en) ? 'ghost' : false), frame: brain, view: [-0.9, 0.25, 0.7] },
      ensemble: { show: part => (skin(part) ? false : [3, 4, 5, 6].includes(part.layer) && !hollow(part) ? 'solid' : part.layer === 2 ? 'ghost' : false), frame: part => brain(part) || tract(part) || heart(part), view: [0.25, 0.04, 1] },
    },
    phases: {
      coeur: [[arteries, { flow: 1 }], [veins, { flow: -1 }], [pulmonaryArtery, { flow: 1, ...glow(BLUE, 1) }], [pulmonaryVein, { flow: -1, ...glow(RED, 1) }]],
      souffle: [[airways, air(1)], [lungs, { scale: [1.04, 1.05, 1.06] }]],
      digestion: [[esophagus, { flow: 1, from: 'top' }]],
      ensemble: [[arteries, { flow: 1 }], [veins, { flow: -1 }], [pulmonaryArtery, { flow: 1, ...glow(BLUE, 1) }], [pulmonaryVein, { flow: -1, ...glow(RED, 1) }]],
    },
  },
  irrigation: {
    show: () => false,
    base: [],
    wave: { around: heart, frequency: 75 },
    legend: legendSupply,
    vessels: phase => SUPPLY[phase].vessels,
    shots: Object.fromEntries(Object.entries(SUPPLY).map(([key, { organ, vessels, view }]) => [key, {
      show: part => (vessels(part) ? 'solid' : organ(part) ? (key === 'coeur' ? 'ghost' : 'solid') : part.layer === 2 && !/tooth/.test(part.en) ? 'ghost' : false),
      frame: key === 'tete' ? any(organ, vessels) : organ, view }])),
    phases: Object.fromEntries(Object.entries(SUPPLY).map(([key, { organ, vessels }]) => [key, [[organ, { alpha: 0.35 }], ...lightVessels(vessels)]])),
  },
  // Le modele masculin n'a ni langue, ni pharynx, ni epiglotte : seuls l'os hyoide, le larynx et leurs muscles bougent.
  deglutition: {
    props: 'deglutition',
    show: part => (any(teeth, hyoid, thyroid, lifters, thyrohyoid, lowerers, esophagus, stomach, chewers)(part) ? 'solid' : mandible(part) || trachea(part) || part.layer === 2 ? 'ghost' : false),
    wave: { around: teeth, frequency: 80 },
    base: [[esophagus, { alpha: 0.4 }], [stomach, { alpha: 0.4 }], [part => lowerers(part) || chewers(part), { alpha: 0.5 }]],
    legend: [[css([1, 0.45, 0.05]), 'bol alimentaire'], [css(ACTIVE), 'muscles qui agissent']],
    shots: Object.fromEntries(['mastication', 'propulsion', 'pharynx', 'oesophage', 'estomac'].map(key => [key, {
      show: part => (any(teeth, hyoid, thyroid, lifters, thyrohyoid, lowerers, esophagus, stomach)(part) || (key === 'mastication' && chewers(part)) ? 'solid' : part.layer === 2 || trachea(part) ? 'ghost' : false),
      frame: key === 'oesophage' ? any(esophagus, hyoid) : key === 'estomac' ? any(stomach) : any(mandible, hyoid, thyroid, teeth), view: key === 'oesophage' ? [1, 0.05, 0.75] : [1, 0.05, 0.45] }])),
    phases: {
      mastication: [[chewers, { ...glow(ACTIVE, 0.9), pulse: 0.02 }], [teeth, glow(LIT, 0.3)]],
      propulsion: [[en(/mylohyoid$/), glow(ACTIVE, 0.9)]],
      pharynx: [[hyoid, { shift: RISE, ...glow(ACTIVE, 0.4) }], [thyroid, { shift: [0, 0.016, 0.007], ...glow(ACTIVE, 0.4) }], [lifters, { shift: [0, 0.005, 0.003], ...glow(ACTIVE, 1) }],
        [thyrohyoid, { shift: [0, 0.014, 0.007], scale: [1.08, 0.86, 1.08], ...glow(ACTIVE, 1) }], [lowerers, { shift: [0, 0.006, 0.003] }]],
      oesophage: [[esophagus, { alpha: 0.5, ...glow(LIT, 0.5) }]],
      estomac: [lit(stomach, { ...glow(LIT, 0.8), pulse: 0.02 })],
    },
  },
  infarctus: {
    clinical: true, props: 'infarctus',
    show: part => (cat(9)(part) || cardiacWall(part) || coronary(part) || en(/^ascending aorta$|arch of aorta|aortic arch/)(part) ? 'solid' : ribs(part) || sternum(part) ? 'ghost' : false),
    base: [[cardiacWall, { alpha: 0.3 }], [coronary, { flow: 1, from: 'top', ...glow(RED, 1) }]],
    legend: [[css(HURT), 'muscle privé de sang'], [css(RED), 'sang des coronaires']],
    phases: {
      normal: [],
      occlusion: [[lad, { flow: 0, alpha: 0.7, ...glow(DEAD, 1) }]],
      ischemie: [[lad, { flow: 0, alpha: 0.7, ...glow(DEAD, 1) }]],
      necrose: [[lad, { flow: 0, alpha: 0.7, ...glow(DEAD, 1) }]],
      reperfusion: [[lad, { flow: 1, from: 'top', ...glow(RED, 1.2) }]],
    },
    view: [0.55, 0.05, 1], frame: cardiacWall,
  },
  avc: {
    clinical: true,
    show: () => false,
    base: [],
    legend: [[css(HURT), 'tissu en souffrance'], [css([1, 0.1, 0.05]), 'cœur de la lésion']],
    shots: Object.fromEntries(['normal', 'occlusion', 'penombre', 'signes', 'agir'].map(key => [key, {
      show: part => (brain(part) ? 'solid' : key === 'signes' && (arm(part) || smile(part)) ? 'solid' : (key === 'signes' || key === 'occlusion') && part.layer === 2 ? 'ghost' : key === 'occlusion' && reads(/common carotid/)(part) ? 'solid' : false),
      frame: key === 'signes' ? any(brain, arm) : key === 'occlusion' ? any(brain, reads(/common carotid/)) : brain, view: key === 'signes' ? [0.15, 0.03, 1] : [1, 0.18, 0.35] }])),
    phases: {
      normal: [[sylvian, glow(ACTIVE, 0.8)]],
      occlusion: [[reads(/common carotid/), { flow: 1 }], [sylvian, glow(HURT, 0.9)]],
      penombre: [[sylvian, glow(HURT, 1.1)], [strokeCore, glow([1, 0.03, 0.02], 1.2)]],
      signes: [[sylvian, glow(HURT, 1)], [strokeCore, glow([1, 0.03, 0.02], 1.2)], [any(arm, smile), glow(HURT, 1.3)]],
      agir: [[sylvian, glow(ACTIVE, 0.7)], [strokeCore, glow([1, 0.03, 0.02], 1)]],
    },
  },
  fracture: {
    clinical: true, props: 'fracture',
    show: () => false,
    base: [[en(/^right tibia$/), glow([0.45, 0.75, 1], 0.9)]],
    legend: [[css([0.75, 0.02, 0.04]), 'sang'], [css([0.1, 0.48, 0.68]), 'cal mou'], [css([0.8, 0.62, 0.32]), 'cal osseux']],
    shots: Object.fromEntries(['intact', 'fracture', 'hematome', 'calmou', 'calosseux', 'remodelage'].map(key => [key, { show: part => (legBones(part) ? 'solid' : leg(part) ? 'ghost' : false), frame: en(/^right tibia$/), close: key === 'intact' ? 1 : 0.38, view: [-0.5, 0.06, 1] }])),
    phases: { intact: [], fracture: [], hematome: [], calmou: [], calosseux: [], remodelage: [] },
  },
  calcul: {
    clinical: true, props: 'calcul',
    show: part => (kidneys(part) || ureters(part) || bladder(part) ? 'solid' : part.layer === 2 ? 'ghost' : false),
    base: [[kidneys, { alpha: 0.5 }], [part => ureters(part) || bladder(part), { alpha: 0.4 }]],
    legend: [[css(URINE), 'urine'], [css([1, 0.7, 0.35]), 'calcul']],
    phases: {
      normal: [urineFlow],
      formation: [urineFlow, [part => kidneys(part) && /right/.test(part.en), glow(ACTIVE, 0.4)]],
      migration: [urineFlow],
      blocage: [[part => rightUrinary(part), glow(URINE, 0.3)]],
      dilatation: [[part => kidneys(part) && /right/.test(part.en), { alpha: 0.6, ...glow([1, 0.2, 0.02], 0.8) }]],
      elimination: [urineFlow],
    },
    view: [-0.15, 0.05, 1], frame: part => rightUrinary(part) || bladder(part),
  },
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
    wave: { around: heart, frequency: 75 },
    // Dans les poumons les couleurs s'inversent : l'artere pulmonaire porte le sang pauvre en oxygene.
    base: [[pulmonaryArtery, { alpha: 0.2, ...glow(BLUE, 1.6) }], [pulmonaryVein, { alpha: 0.2, ...glow(RED, 1.6) }]],
    phases: {
      arteres: [[heart, glow(RED, 0.6)], [arteries, { flow: 1, alpha: 0.5, ...glow(RED, 0.9) }], [veins, { alpha: 0.18 }]],
      tissus: [[arteries, { flow: 1, alpha: 0.5, ...glow(RED, 0.7) }], [veins, { flow: -1, alpha: 0.5, ...glow(BLUE, 0.7) }], [organs, { solid: true, alpha: 0.13, ...glow(ACTIVE, 0.25) }]],
      veines: [[heart, glow(BLUE, 0.6)], [veins, { flow: -1, alpha: 0.5, ...glow(BLUE, 0.9) }], [arteries, { alpha: 0.18 }]],
      aller: [[pulmonaryArtery, { flow: 1, alpha: 0.55, ...glow(BLUE, 1.4) }], [heart, glow(BLUE, 0.5)], [lungs, { solid: true, alpha: 0.2 }], [part => arteries(part) || veins(part), { alpha: 0.15 }]],
      retour: [[pulmonaryVein, { flow: -1, alpha: 0.55, ...glow(RED, 1.4) }], [heart, glow(RED, 0.5)], [lungs, { solid: true, alpha: 0.2 }], [part => arteries(part) || veins(part), { alpha: 0.15 }]],
    },
    frame: part => heart(part) || part.layer === 3 || part.layer === 4,
  },
  // Onde de pouls : le front lumineux va bien plus lentement que dans la realite, sinon on ne le verrait pas.
  pouls: {
    beating: heart,
    show: part => (heart(part) || arteries(part) ? 'solid' : part.layer === 2 ? 'ghost' : false),
    base: [],
    wave: { around: heart, frequency: 75 },
    phases: {
      ejection: [[heart, glow(RED, 0.6)]],
      onde: [[arteries, { flow: 1 }]],
      retour: [[arteries, glow(RED, 0.35)]],
    },
    view: [0.35, 0.05, 1],
    frame: part => heart(part) || arteries(part),
  },
  // Aires du cerveau : une fonction principale par region, tres simplifie.
  cerveau: {
    show: part => (brain(part) ? 'solid' : false),
    base: [],
    legend: [[css(ACTIVE), 'région décrite']],
    phases: {
      mouvement: [area(en(/precentral gyrus$/))],
      toucher: [area(en(/postcentral gyrus$/))],
      vue: [area(en(/occipital lobe$|occipital pole|cuneus$|lingual gyrus|occipital gyrus$/))],
      ouie: [area(en(/superior temporal gyrus$|transverse temporal/))],
      memoire: [[brain, { alpha: 0.12 }], area(en(/hippocampus$/))],
      equilibre: [area(en(/cerebell(um|ar vermis)/))],
    },
    view: [-1, 0.3, 0.35],
    frame: brain,
  },
  // Corps feminin : trajet de l'ovocyte. Les deux cotes s'animent ensemble, alors qu'un seul ovaire ovule d'ordinaire.
  ovocyte: {
    show: part => (genital(part) ? 'solid' : /pubis|ilium|ischium|^sacrum$|^coccyx$/.test(part.en) ? 'ghost' : false),
    base: [[genital, { alpha: 0.5 }], [inGenital(/ ovary$/), glow(EGG, 0.3)]],
    legend: [[css(EGG), 'ovocyte']],
    phases: {
      ovaire: [lit(inGenital(/ ovary$/), { ...glow(EGG, 1.5), pulse: 0.05 })],
      capture: [[inGenital(/ ovary$/), glow(EGG, 0.5)], [inGenital(/fibria|infundibulum/), { alpha: 1, flow: 1, from: 'outer', ...glow(EGG, 1.4) }]],
      ampoule: [[inGenital(/ampulla/), { alpha: 0.9, flow: 1, from: 'outer', ...glow(EGG, 1.3) }]],
      trajet: [[inGenital(/ampulla/), { alpha: 0.7, flow: 1, from: 'outer', ...glow(EGG, 0.6) }], [inGenital(/isthmus of fallopian/), { alpha: 0.9, flow: 1, from: 'outer', ...glow(EGG, 1.3) }]],
      uterus: [[inGenital(/of uterus$|uterine segment/), { alpha: 0.9, ...glow(EGG, 0.9) }]],
    },
    view: [0.25, 0.25, 1],
    frame: genital,
  },
  respiration: {
    show: part => ([diaphragm, intercostals, ribs, sternum, lungs, airways].some(test => test(part)) ? 'solid' : part.layer === 2 ? 'ghost' : false),
    base: [[intercostals, { alpha: 0.12 }], [ribs, { alpha: 0.28 }], [sternum, { alpha: 0.28 }], [lungs, { alpha: 0.2 }], [diaphragm, { alpha: 0.7 }]],
    legend: [[css(AIR), 'air']],
    phases: { inspiration: [...inhaled, [airways, air(1)]], suivi: [...inhaled, [airways, air(1)]], expiration: [[airways, air(-1)]] },
    frame: part => lungs(part) || diaphragm(part) || airways(part),
  },
  digestion: {
    show: part => (tract(part) ? 'solid' : part.layer === 2 ? 'ghost' : false),
    wave: { around: female ? esophagus : teeth, frequency: 80 },
    base: [[tract, { alpha: 0.2 }]],
    phases: {
      bouche: [lit(teeth)],
      oesophage: [lit(esophagus, { flow: 1, alpha: 0.5, from: 'top' })],
      estomac: [lit(stomach, { pulse: 0.035 })],
      duodenum: [lit(duodenum, { flow: 1, alpha: 0.5, from: 'top' }), [glands, { alpha: 0.6, ...glow(BILE, 0.8) }]],
      grele: [lit(en(/^jejunum$/), { flow: 1, alpha: 0.5, pulse: 0.012, from: 'top' }), lit(en(/^ileum/), { flow: -1, alpha: 0.5, pulse: 0.012, from: CAECUM })],
      colon: [lit(colon, { flow: 1, alpha: 0.5, from: CAECUM })],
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
    wave: { around: heart, frequency: 75 },
    phases: {
      ensemble: [[arteries, { flow: 1, alpha: 0.5, ...glow(RED, 0.8) }], [veins, { flow: -1, alpha: 0.5, ...glow(BLUE, 0.8) }],
        [pulmonaryArtery, { flow: 1, alpha: 0.45, ...glow(BLUE, 1) }], [pulmonaryVein, { flow: -1, alpha: 0.45, ...glow(RED, 1) }], [heart, glow(RED, 0.45)]],
    },
    frame: part => lungs(part) || diaphragm(part) || heart(part) || ribs(part),
  },
  // Appareil urinaire : le modele n'a ni nephron ni bassinet, l'urine n'est suivie qu'a partir des ureteres.
  urine: {
    show: part => ([kidneys, renalArteries, renalVeins, ureters, bladder, urethra, greatVessels].some(test => test(part)) ? 'solid' : part.layer === 2 ? 'ghost' : false),
    base: [[part => [renalArteries, renalVeins, greatVessels].some(test => test(part)), { alpha: 0.16 }], [part => ureters(part) || bladder(part) || urethra(part), { alpha: 0.4 }], [kidneys, { alpha: 0.75 }]],
    legend: [[css(URINE), 'urine'], [css(RED), 'sang vers le rein'], [css(BLUE), 'sang qui en repart']],
    phases: {
      filtration: [[renalArteries, { flow: 1, alpha: 0.5, from: 'inner', ...glow(RED, 1) }], [renalVeins, { flow: -1, alpha: 0.5, from: 'inner', ...glow(BLUE, 1) }], [kidneys, { alpha: 0.8, ...glow(ACTIVE, 0.5) }]],
      ureteres: [[kidneys, { alpha: 0.8 }], [ureters, { flow: 1, alpha: 0.5, from: 'top', ...glow(URINE, 0.9) }]],
      stockage: [[ureters, { flow: 1, alpha: 0.45, from: 'top', ...glow(URINE, 0.6) }], [bladder, { alpha: 0.75, scale: [1.18, 1.3, 1.18], ...glow(URINE, 0.8) }]],
      miction: [[bladder, { alpha: 0.75, scale: [0.86, 0.72, 0.86], ...glow(ACTIVE, 0.7) }], [urethra, { flow: 1, alpha: 0.5, from: 'top', ...glow(URINE, 1.1) }]],
    },
    frame: part => kidneys(part) || bladder(part) || ureters(part),
  },
  // Voie visuelle : l'une des rares voies nerveuses completes du modele (sans les radiations optiques).
  vision: {
    show: part => ([eyes, opticNerves, chiasm, opticTracts, geniculate, occipital].some(test => test(part)) ? 'solid' : part.layer === 5 && !female ? 'ghost' : false),
    base: [[part => [eyes, opticNerves, chiasm, opticTracts, geniculate, occipital].some(test => test(part)), { alpha: 0.35 }]],
    legend: [[css(SIGNAL), 'signal nerveux']],
    phases: {
      oeil: [[eyes, { alpha: 0.9, ...glow(SIGNAL, 0.7) }], [opticNerves, { flow: 1, alpha: 0.6, from: 'front', ...glow(SIGNAL, 1) }]],
      chiasma: [[chiasm, { alpha: 1, ...glow(SIGNAL, 1.6) }], [opticNerves, { flow: 1, alpha: 0.5, from: 'front', ...glow(SIGNAL, 0.7) }], [opticTracts, { flow: 1, alpha: 0.6, from: 'front', ...glow(SIGNAL, 1) }]],
      relais: [[opticTracts, { flow: 1, alpha: 0.6, from: 'front', ...glow(SIGNAL, 0.8) }], [geniculate, { alpha: 1, ...glow(SIGNAL, 1.6) }]],
      cortex: [[geniculate, { alpha: 1, ...glow(SIGNAL, 0.8) }], [occipital, { alpha: 1, ...glow(SIGNAL, 0.9) }]],
    },
    view: [-0.75, 0.75, 0.6],
    frame: part => eyes(part) || occipital(part),
  },
  ...Object.fromEntries(Object.keys(JOINTS).map(id => [id, movement(id)])),
};
