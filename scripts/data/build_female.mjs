// Corps feminin : tous les maillages du Human Reference Atlas feminin v2.0, simplifies et ranges par systeme,
// au meme format que le corps masculin (atlas.json + un fichier par couche).
// usage : node build_female.mjs <3d-vh-f-united.glb> <organes_fr.tsv> <dossier sortie> [triangles cibles]
// Source : HuBMAP Human Reference Atlas, corps feminin v2.0, CC BY 4.0 (Visible Human Female et atlas associes).
import fs from 'node:fs';
import path from 'node:path';
import { readGlb, readNames, splitName, pack, MeshoptSimplifier, MeshoptEncoder } from './hra.mjs';

const [glbFile, namesFile, outDir, budgetArg] = process.argv.slice(2);
const budget = Number(budgetArg || 1_700_000);
await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
fs.mkdirSync(outDir, { recursive: true });

// Le placenta est un organe de reference a part : ce corps n'est pas celui d'une femme enceinte.
const EXCLUDED = new Set(['VH_F_placenta']);
// Part de triangles conservee, selon la richesse du maillage d'origine.
const WEIGHT = { VH_F_skin: 0.5, VH_F_mammary_gland: 0.22, VH_F_eyes: 0.14, VH_F_nerves_of_eye: 0.3, VH_F_muscles_of_eye: 0.3,
  Allen_brain: 1.2, VH_F_vertebrae: 0.9, VH_F_tracheobronchial_tree: 0.6, Yao_lymph_node: 0.12 };

// Groupes du fichier source -> nom (anglais technique, francais), dans l'ordre d'affichage.
const GROUPS = {
  VH_F_skin: ['skin', 'Peau'], VH_F_mammary_gland: ['breast', 'Sein'], VH_F_eyes: ['eyes', 'Yeux'],
  VH_F_nerves_of_eye: ['nerves of the eye', 'Nerfs de l’œil'], Allen_brain: ['brain', 'Encéphale'],
  VH_F_spinal_cord: ['spinal cord', 'Moelle spinale'], VH_F_muscles_of_eye: ['muscles of the eye', 'Muscles de l’œil'],
  VH_F_muscles_of_knee: ['muscles of the knee', 'Muscles du genou'], VH_F_vagina: ['vagina', 'Vagin'],
  VH_F_fallopian_tube: ['uterine tubes', 'Trompes utérines'], VH_F_ligaments_of_uterus_and_ovaries: ['uterine ligaments', 'Ligaments de l’utérus et des ovaires'],
  VH_F_ovary: ['ovaries', 'Ovaires'], VH_F_uterus: ['uterus', 'Utérus'], VH_F_palatine_tonsil: ['palatine tonsils', 'Tonsilles palatines'],
  VH_F_colon: ['colon', 'Côlon'], VH_F_small_intestine: ['small intestine', 'Intestin grêle'], VH_F_biliary_tree: ['biliary tree', 'Voies biliaires'],
  VH_F_liver: ['liver', 'Foie'], VH_F_pancreas: ['pancreas', 'Pancréas'], VH_F_gallbladder_: ['gallbladder', 'Vésicule biliaire'],
  VH_F_upper_urinary_tract: ['kidneys and ureters', 'Reins et uretères'], VH_F_urinary_bladder: ['urinary bladder', 'Vessie'],
  VH_F_heart: ['heart', 'Cœur'], VH_F_blood_vasculature: ['blood vessels', 'Vaisseaux sanguins'], VH_F_lungs: ['lungs', 'Poumons'],
  VH_F_larynx: ['larynx', 'Larynx'], VH_F_tracheobronchial_tree: ['tracheobronchial tree', 'Arbre trachéo-bronchique'],
  VH_F_spleen: ['spleen', 'Rate'], VH_F_thymus: ['thymus', 'Thymus'], Yao_lymph_node: ['lymph node', 'Nœud lymphatique (modèle détaillé)'],
  VH_F_pelvis: ['pelvis', 'Bassin'], VH_F_lower_limb: ['lower limbs', 'Membres inférieurs'], VH_F_vertebrae: ['vertebral column', 'Colonne vertébrale'],
};
const SYSTEMS = {
  VH_F_nervous_system: ['nervous system', 'Système nerveux'], VH_F_reproductive_system: ['female reproductive system', 'Appareil génital féminin'],
  VH_F_digestive_system: ['digestive system', 'Appareil digestif'], VH_F_urinary_system: ['urinary system', 'Appareil urinaire'],
  VH_F_circulatory_system: ['circulatory system', 'Appareil circulatoire'], VH_F_respiratory_system: ['respiratory system', 'Appareil respiratoire'],
  VH_F_lymphatic_system: ['lymphatic system', 'Système lymphatique'], VH_F_skeletal_system: ['skeleton', 'Squelette'],
};

// Couches : 0 peau, 1 muscles, 2 squelette, 3 arteres, 4 veines, 5 nerfs et encephale, 6 organes.
function layerOf(group, name) {
  if (group === 'VH_F_skin' || /_fat_[LR]$/.test(name)) return 0;
  if (group.startsWith('VH_F_muscles')) return 1;
  if (['VH_F_pelvis', 'VH_F_lower_limb', 'VH_F_vertebrae'].includes(group)) return 2;
  if (group === 'VH_F_blood_vasculature') return /vein|vena|venous|sinus/.test(name) ? 4 : 3;
  if (['Allen_brain', 'VH_F_spinal_cord', 'VH_F_nerves_of_eye'].includes(group)) return 5;
  return 6;
}

// Categorie de materiau (couleur et aspect), dans l'ordre de web/src/engine/materials.js.
function categoryOf(group, name, layer) {
  if (/nipple|areol/.test(name)) return 0;
  if (/menisc|cartilag|cornea|lens/.test(name)) return 3;
  if (/ligament|tendon|dura_mater|enthesis|sclera/.test(name)) return 4;
  if (layer < 5) return [0, 1, 2, 5, 6][layer];
  if (layer === 5) return group === 'Allen_brain' ? 8 : 7;
  if (group === 'VH_F_upper_urinary_tract') return /ureter/.test(name) ? 14 : 12;
  return { VH_F_heart: 9, VH_F_liver: 10, VH_F_lungs: 11, VH_F_spleen: 13 }[group] ?? 14;
}

const { found, geometry } = readGlb(glbFile);
const names = readNames(namesFile);
const items = found.filter(f => f.name.length && !EXCLUDED.has(f.group));
const missing = new Set();

// Repere commun : pieds au sol (y = 0), corps centre. +x est la gauche du sujet, +z l'avant.
const box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
const meshes = items.map(item => {
  const g = geometry(item.node);
  if (item.group === 'VH_F_skin') for (let v = 0; v < g.positions.length; v++) {
    box.min[v % 3] = Math.min(box.min[v % 3], g.positions[v]);
    box.max[v % 3] = Math.max(box.max[v % 3], g.positions[v]);
  }
  return g;
});
const offset = [-(box.min[0] + box.max[0]) / 2, -box.min[1], -(box.min[2] + box.max[2]) / 2];
for (const g of meshes) for (let v = 0; v < g.positions.length; v++) g.positions[v] += offset[v % 3];

const wanted = items.map((item, i) => meshes[i].indices.length / 3 * (WEIGHT[item.group] ?? 1));
const ratio = budget / wanted.reduce((a, b) => a + b, 0);

function french(item) {
  const { stem, side, mark } = splitName(item.name, item.group);
  let fr = names.get(stem) || '';
  if (!fr) missing.add(stem);
  const en = (side ? (side === 'L' ? 'left ' : 'right ') : '') + stem.replace(/_+/g, ' ').trim() + (mark ? ` ${mark}` : '');
  // Le cote n'est pas repete s'il figure deja dans le nom.
  if (fr && side && !/gauche|droit/i.test(fr)) fr += side === 'L' ? ' (côté gauche)' : ' (côté droit)';
  return { en, fr: fr && mark ? `${fr} ${mark}` : fr, stem, side };
}

const parts = [], files = {}, members = new Map(), pairs = new Map();
const join = (map, key, i) => map.set(key, [...(map.get(key) || []), i]);
let source = 0, kept = 0;
items.forEach((item, at) => {
  const { positions, indices } = meshes[at];
  source += indices.length / 3;
  const target = Math.min(indices.length / 3, Math.max(300, Math.round(wanted[at] * ratio)));
  const [simple] = MeshoptSimplifier.simplify(indices, positions, 3, target * 3, 0.0015, ['ErrorAbsolute']);
  const tris = new Uint32Array(simple);
  if (tris.length < 30) return;
  const layer = layerOf(item.group, item.name);
  const file = files[layer] ||= { chunks: [], size: 0 };
  const packed = pack(positions, tris, file.size);
  file.chunks.push(...packed.chunks);
  file.size += packed.size;
  kept += tris.length / 3;
  const { en, fr, stem, side } = french(item);
  const i = parts.push({ id: item.name, en, fr, cat: categoryOf(item.group, item.name, layer), layer, mesh: packed.mesh }) - 1;
  join(members, item.group, i);
  join(members, item.chain[1], i);
  if (side) join(pairs, `${item.group}|${stem}`, i);
});

// Ensembles : appareils, organes, et les paires gauche-droite.
const groups = [];
for (const [key, [en, fr]] of [...Object.entries(SYSTEMS), ...Object.entries(GROUPS)]) {
  const els = members.get(key);
  if (els?.length > 1 || (els && !parts.some(p => p.en === en))) groups.push({ id: key, en, fr, els });
}
for (const [key, els] of pairs) {
  if (els.length < 2) continue;
  const stem = key.split('|')[1];
  const en = stem.replace(/_+/g, ' ').trim(), fr = names.get(stem);
  if (fr && !groups.some(g => g.en === en) && !parts.some(p => p.en === en)) groups.push({ id: key, en, fr, els });
}

const meta = { sex: 'f', parts, groups, files: {} };
for (const [layer, file] of Object.entries(files)) {
  const name = `layer${layer}.bin`;
  fs.writeFileSync(path.join(outDir, name), Buffer.concat(file.chunks));
  meta.files[layer] = { name, bytes: file.size };
}
meta.stats = { parts: parts.length, sourceTriangles: source, triangles: kept };
fs.writeFileSync(path.join(outDir, 'atlas.json'), JSON.stringify(meta));
console.log(meta.stats, meta.files, 'hauteur', (box.max[1] - box.min[1]).toFixed(3), 'noms manquants', [...missing]);

// Controle des cotes : une piece "gauche" doit etre a +x de sa jumelle.
const centre = p => (p.mesh.min[0] + p.mesh.max[0]) / 2;
const swapped = [...pairs].flatMap(([key, els]) => {
  const l = els.filter(i => parts[i].en.startsWith('left ')), r = els.filter(i => parts[i].en.startsWith('right '));
  if (!l.length || !r.length) return [];
  const mean = list => list.reduce((n, i) => n + centre(parts[i]), 0) / list.length;
  return mean(l) < mean(r) ? [`${key} (${mean(l).toFixed(3)} / ${mean(r).toFixed(3)})`] : [];
});
console.log('paires inversees :', swapped.length);
if (process.env.LIST_SWAPPED) console.log(swapped.join('\n'));
