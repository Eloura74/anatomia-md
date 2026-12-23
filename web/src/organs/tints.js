// Couleurs des organes : regions du cerveau et conventions des planches d'anatomie (illustratif).
import * as THREE from 'three';

// Cerveau : une teinte par grande region, pour se reperer (l'ordre des regles compte).
export const BRAIN = [
  [/ventricle|aqueduct|central_canal|_horn_/, '#7fb6d6', 'Ventricules'],
  [/white_matter|corpus_callosum|commissure|_tract|radiation|chiasm|fornix/, '#e8e0cc', 'Substance blanche'],
  [/cerebell|vermis/, '#b9735f', 'Cervelet'],
  [/thalam|geniculate|habenul|pineal|zona_incerta|hth|pretectal|pulvinar|ventral_posterior|midline_nuclear/, '#d8b25a', 'Diencéphale'],
  [/caudate|putamen|pallidus|accumbens|claustrum|basal_forebrain|subthalamic/, '#8fae72', 'Noyaux de la base'],
  [/insula|limen/, '#c58fb0', 'Insula'],
  [/cingulate|hippocamp|amygd|isthmus|septal|lateral_nucleus|medial_nucleus|central_nuclear|cortical_nucleus|stria_terminalis/, '#a877a8', 'Système limbique'],
  [/frontal|precentral|orbital|gyrus_rectus|paracentral_lobule_rostral|rostral_gyrus|subcallosal/, '#d98c7a', 'Lobe frontal'],
  [/parietal|postcentral|supramarginal|angular|precuneus|paracentral_lobule_caudal/, '#d9bd8b', 'Lobe pariétal'],
  [/occipital_pole|_occipital_gyrus|cuneus|lingual/, '#8d9fc9', 'Lobe occipital'],
  [/temporal|heschl|planum|fusiform|perirhinal|ambiens/, '#7faf9f', 'Lobe temporal'],
  [/olfactory|piriform/, '#cdb46f', 'Régions olfactives'],
  [/pons|pontine|medulla|midbrain|substantia|colliculus|peduncle|red_nucleus|olive/, '#c9a08a', 'Tronc cérébral'],
];
const DIRECTIONS = { cerveau: [1, 0.22, 0.62], genou: [0.45, 0.12, 1], rachis: [0.85, 0.1, 0.55], oeil: [0.45, 0.25, 1], reins: [0, 0.06, 1], pelvis: [0.6, 0.18, 1] };
const directionOf = id => new THREE.Vector3(...(DIRECTIONS[id] || [0.22, 0.12, 1]));

// Couleurs conventionnelles des planches d'anatomie ; a defaut, celle de la source.
const TINTS = [
  [/portal_vein/, '#5b63b0'],
  [/(vein|vena|coronary_sinus)/, '#3d5fb4'],
  [/(artery|aort|trunk|branch|descending_artery)/, '#b5332b'],
  [/pulmonary_vein/, '#b5473d'],
  [/nerve/, '#e3c25a'],
  [/(bile|hepatic_duct|cystic_duct|gallbladder)/, '#6f8f4e'],
  [/(duct)/, '#8fa968'],
  [/(cartilage|trachea|bronch|carina)/, '#c9d3cf'],
  [/(ligament|tendon|enthesis|fibromuscular)/, '#d9cfb8'],
  [/(valve)/, '#e3cbb4'],
  [/papillary|muscle|rectus|oblique_extraocular|cricoaryt|thyroaryt|vocalis|arytenoid$|cricothyroid|thyroepi/, '#93332c'],
  [/(vertebra|femur|tibia|fibula|patella|sacrum|coccyx|ilium|ischium|pubis|condyle)/, '#ddd0b2'],
  [/(atrium)/, '#a8453f'],
  [/(ventricle$|heart_left|heart_right|interventricular)/, '#8f2b28'],
  [/liver|hepatic|segment$|caudate_lobe|quadrate/, null],
];
export function tint(part) {
  const id = part.id.toLowerCase();
  if (part.unverified) return new THREE.Color('#8b8d92');
  // Segments pulmonaires : une teinte par segment, comme sur les planches.
  if (part.group === 'VH_M_lungs') {
    let n = 0;
    for (const c of part.id.replace(/^VH_M_(left|right)_/, '')) n = (n * 31 + c.charCodeAt(0)) >>> 0;
    return new THREE.Color().setHSL(((n % 11) / 11 + 0.02) % 1, 0.34, 0.62, THREE.SRGBColorSpace);
  }
  if (part.group === 'VH_M_spleen') return new THREE.Color('#7e3a4c');
  if (part.group === 'VH_M_urinary_bladder') return new THREE.Color('#c4897c');
  if (part.group === 'VH_M_prostate_gland' && !/duct/.test(id)) return new THREE.Color(/peripheral/.test(id) ? '#b9806a' : /central/.test(id) ? '#c99a62' : /transition/.test(id) ? '#8c9a74' : '#c2907c');
  if (part.group === 'Allen_brain') {
    const region = BRAIN.find(([re]) => re.test(id));
    if (region) return new THREE.Color(region[1]);
  } else {
    for (const [re, color] of TINTS) if (re.test(id)) {
      if (color) return new THREE.Color(color);
      break;
    }
  }
  const color = new THREE.Color().setRGB(...part.color, THREE.LinearSRGBColorSpace);
  // Les teintes tres sombres de la source sont relevees pour garder le modele lisible.
  const hsl = color.getHSL({}, THREE.SRGBColorSpace);
  return color.setHSL(hsl.h, Math.min(0.62, hsl.s), Math.max(0.32, Math.min(0.72, hsl.l)), THREE.SRGBColorSpace);
}
