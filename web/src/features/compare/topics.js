// Sujets de la comparaison : pieces a montrer dans chaque corps. Textes : content/lexique/comparaison_fr.txt.
const en = re => part => re.test(part.en), cat = n => part => part.cat === n, layer = n => part => part.layer === n;
const any = (...tests) => part => tests.some(test => test(part));
const skin = en(/^skin$/), bones = layer(2);
const both = test => ({ m: test, f: test });
const front = [0.12, 0.05, 1];

// main : pieces pleines ; ghost : reperes ; layers : couches necessaires ; measure : cote lue sur la boite des pieces.
export const TOPICS = {
  ensemble: { main: both(bones), ghost: both(skin), layers: [2, 0], view: front, measure: { of: both(skin), axis: 'y', text: 'Taille' } },
  squelette: { main: both(bones), ghost: both(() => false), layers: [2], view: front },
  bassin: {
    main: { m: en(/^(left|right) hip bone$|^sacrum$|^coccyx$|coccygeal/), f: en(/(ilium|ischium|pubis) (spongy|compact) bone$|^sacrum$|^coccyx$/) },
    ghost: both(en(/^(left|right) femur$|^lumbar vertebra|lumbar vertebra$/)), layers: [2], view: [0.1, 0.35, 1], measure: { axis: 'x', text: 'Largeur du bassin' },
  },
  genital: {
    main: { m: en(/penis|testis$|epididymis$|deferent duct$|prostate|seminal vesicle$|^urethra$|^urinary bladder$/), f: part => part.layer === 6 && /ovar|\buter(us|ine)|fallopian|cervix|cervicovaginal|vagina|mesovarium|mesosalpinx|fibria|urinary bladder/.test(part.en) },
    ghost: both(en(/hip bone$|(ilium|ischium|pubis) compact bone$|^sacrum$/)), layers: [2, 6], view: [0.45, 0.25, 1],
  },
  coeur: {
    main: { m: any(en(/^wall of heart$|^ascending aorta$|^arch of aorta$|^pulmonary (artery|vein|valve)$|^superior vena cava$/), en(/coronary|cardiac vein/)), f: any(cat(9), part => (part.layer === 3 || part.layer === 4) && (/^(ascending aorta|aortic arch|pulmonary trunk|superior vena cava)|(left|right) pulmonary artery|pulmonary vein|coronary|cardiac vein|anterior descending|circumflex/).test(part.en)) },
    focus: { m: en(/^wall of heart$/), f: cat(9) }, ghost: both(en(/ rib( \d+)?$|sternum$/)), layers: [2, 6, 3, 4], view: [0.3, 0.08, 1],
  },
  digestif: {
    main: { m: en(/^(esophagus|stomach|duodenum|jejunum|ileum|colon|rectum|liver|gallbladder|pancreas|appendix)$/), f: part => part.layer === 6 && /esophagus|^stomach$|duodenum|jejenum|jejunum|^ileum|colon|caecum|rectum|appendix|gallbladder|pancrea|capsule of the liver|(superior|inferior|posterior|anterior|lateral|medial)\w* segment1?$/.test(part.en) && !/bronch/.test(part.en) },
    ghost: both(bones), layers: [2, 6], view: front,
  },
  urinaire: {
    main: { m: en(/^(left|right) (kidney|ureter)$|^urinary bladder$|^urethra$/), f: any(cat(12), en(/ureter$|urinary bladder/)) },
    ghost: both(bones), layers: [2, 6], view: front,
  },
};
