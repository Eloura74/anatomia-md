// Corps feminin, assemble de trois sources issues de la meme femme (Visible Human Female), au meme format que
// le corps masculin (atlas.json + un fichier par couche) :
//   - Human Reference Atlas feminin v2.0 (HuBMAP, CC BY 4.0) : organes, bassin, colonne, jambes ;
//   - The Every Body Exhibit v0.4 (Solara Frequency Foundation, CC BY 4.0) : crane, cage thoracique,
//     membres superieurs, pieds et quelques organes, reconstruits automatiquement du scanner et NON VERIFIES ;
//   - Andreassen et al. 2023 (CC BY 4.0) : muscles des membres inferieurs, pris dans slorksmo/human-atlas.
// L'enveloppe est dessinee : corps modele MakeHuman (CC0), regle par sa morphologie globale et le squelette, sans suivre
// chaque piece (female_envelope.mjs). Les os des bras et des pieds sont poses dans cette silhouette.
// usage : node build_female.mjs <3d-vh-f-united.glb> <every_body_female.glb> <human-atlas/public/models>
//                               <mpfb2/src/mpfb/data> <organes_fr.tsv> <dossier sortie> [triangles cibles]
import fs from 'node:fs';
import path from 'node:path';
import { Vector3 } from 'three';
import { readGlb, readNames, splitName, pack, MeshoptSimplifier, MeshoptEncoder } from './hra.mjs';
import { ctParts, donorParts, placeLimbs } from './female_extra.mjs';
import { buildEnvelope } from './female_envelope.mjs';

const [glbFile, ctFile, donorDir, bodyDir, namesFile, outDir, budgetArg] = process.argv.slice(2);
const budget = Number(budgetArg || 2_200_000);
await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
fs.mkdirSync(outDir, { recursive: true });

// Le placenta est un organe de reference a part : ce corps n'est pas celui d'une femme enceinte.
const EXCLUDED = new Set(['VH_F_placenta']);
// Part de triangles conservee, selon la richesse du maillage d'origine.
const WEIGHT = { VH_F_skin: 1.2, ct_bone: 0.55, ct_organ: 0.5, donor: 0.9, drawn: 1.1, VH_F_mammary_gland: 0.22, VH_F_eyes: 0.14, VH_F_nerves_of_eye: 0.3, VH_F_muscles_of_eye: 0.3,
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

const EXTRA_GROUPS = {
  ribs: ['ribs', 'Côtes'], thoracic_cage: ['thoracic cage', 'Cage thoracique'], upper_limbs: ['upper limbs', 'Membres supérieurs'],
  lower_muscles: ['muscles of the lower limbs', 'Muscles des membres inférieurs'], endocrine: ['endocrine glands', 'Glandes endocrines'],
};

// Couches : 0 peau, 1 muscles, 2 squelette, 3 arteres, 4 veines, 5 nerfs et encephale, 6 organes.
function layerOf(group, name) {
  if (group === 'VH_F_skin' || /_fat_[LR]$|nipple|areol/.test(name)) return 0;
  if (group.startsWith('VH_F_muscles')) return 1;
  if (['VH_F_pelvis', 'VH_F_lower_limb', 'VH_F_vertebrae'].includes(group)) return 2;
  if (group === 'VH_F_blood_vasculature') return /vein|vena|venous|sinus/.test(name) ? 4 : 3;
  if (['Allen_brain', 'VH_F_spinal_cord', 'VH_F_nerves_of_eye'].includes(group)) return 5;
  return 6;
}

// Categorie de materiau (couleur et aspect), dans l'ordre de web/src/engine/materials.js.
function categoryOf(group, name, layer) {
  if (/nipple|areol/.test(name)) return 16;
  if (/menisc|cartilag|cornea|lens/.test(name)) return 3;
  if (/ligament|tendon|dura_mater|enthesis|sclera/.test(name)) return 4;
  if (layer < 5) return [0, 1, 2, 5, 6][layer];
  if (layer === 5) return group === 'Allen_brain' ? 8 : 7;
  if (group === 'VH_F_upper_urinary_tract') return /ureter/.test(name) ? 14 : 12;
  return { VH_F_heart: 9, VH_F_liver: 10, VH_F_lungs: 11, VH_F_spleen: 13 }[group] ?? 14;
}

const hra = readGlb(glbFile), ct = readGlb(ctFile);
const names = readNames(namesFile);
const items = hra.found.filter(f => f.name.length && !EXCLUDED.has(f.group) && !EXCLUDED.has(f.name))
  .map(f => ({ ...f, geometry: hra.geometry(f.node) }));
const missing = new Set();

const skin = items.find(i => i.name === 'VH_F_skin'), tibia = side => items.find(i => i.name === `VH_F_tibia_${side}`).geometry;
const tibias = { L: tibia('L'), R: tibia('R') }, own = items.filter(i => i !== skin);
// Premier passage : la peau de l'atlas donne les longueurs et l'ouverture des bras ; second : les os vont dans la silhouette.
const draft = [...ctParts(ct), ...donorParts(donorDir)], envelope = buildEnvelope(bodyDir, [...own, ...draft], placeLimbs({ skin: skin.geometry, tibias, extra: draft }));
const extra = [...ctParts(ct), ...donorParts(donorDir)], copy = g => ({ positions: g.positions.slice(), indices: g.indices.slice() });
placeLimbs({ skin: copy(envelope.skin), tibias, extra });
const inside = [...own, ...extra];
skin.geometry = envelope.skin;
skin.marks = envelope.marks;
const DRAWN = { layer: 0, src: 'mh', group: 'drawn', weight: 'drawn', stem: '', side: '', groups: [] };
extra.push({ ...DRAWN, name: 'MH_hair', en: 'set of head hairs', fr: 'cheveux', cat: 0, geometry: envelope.hair }, { ...DRAWN, name: 'MH_brows', en: 'set of eyebrows', fr: 'sourcils et cils', cat: 0, geometry: envelope.brows },
  { ...DRAWN, name: 'MH_eyes', en: 'eyeball', fr: 'globe oculaire', cat: 4, geometry: envelope.eyes.geometry, marks: envelope.eyes.marks });
skin.src = 'mh';
const loose = inside.map(({ name, geometry: { positions: p, indices } }) => {
  let out = 0, far = 0, n = 0;
  for (let k = 0; k < indices.length; k += Math.max(1, Math.round(indices.length / 3000))) {
    const i = indices[k] * 3; n++; const q = new Vector3(p[i], p[i + 1], p[i + 2]); if (!envelope.closed.inside(q)) { out++; far = Math.max(far, envelope.closed.distance(q)); } }
  return { name, part: out / n, far };
}).filter(r => r.far > 0.0005 && !/nipple|areol/.test(r.name)).sort((a, b) => b.far - a.far);
console.log(`hors de la peau : ${loose.length} pieces`, loose.slice(0, 15).map(r => `${r.name} ${(r.part * 100).toFixed(1)} % ${(r.far * 1000).toFixed(1)} mm`).join(' ; '));

// Repere commun : pieds au sol (y = 0), corps centre. +x est la gauche du sujet, +z l'avant.
const box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
for (let v = 0; v < skin.geometry.positions.length; v++) {
  box.min[v % 3] = Math.min(box.min[v % 3], skin.geometry.positions[v]);
  box.max[v % 3] = Math.max(box.max[v % 3], skin.geometry.positions[v]);
}
const offset = [-(box.min[0] + box.max[0]) / 2, -box.min[1], -(box.min[2] + box.max[2]) / 2];
const all = [...items, ...extra];
for (const item of all) {
  for (let v = 0; v < item.geometry.positions.length; v++) item.geometry.positions[v] += offset[v % 3];
  item.marks = item.marks?.map(m => m.map((x, k) => +(k < 3 ? x + offset[k] : x).toFixed(4)));
}

const wanted = all.map(item => item.geometry.indices.length / 3 * (WEIGHT[item.weight || item.group] ?? 1));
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

const parts = [], files = {}, members = new Map(), pairs = new Map(), shared = new Map();
const join = (map, key, i) => map.set(key, [...(map.get(key) || []), i]);
let source = 0, kept = 0;
all.forEach((item, at) => {
  const { positions, indices } = item.geometry;
  source += indices.length / 3;
  const target = Math.min(indices.length / 3, Math.max(300, Math.round(wanted[at] * ratio)));
  const [simple] = MeshoptSimplifier.simplify(indices, positions, 3, target * 3, item.src === 'mh' ? 0.00025 : 0.0015, ['ErrorAbsolute']);
  const tris = new Uint32Array(simple);
  if (tris.length < 30) return;
  const layer = item.layer ?? layerOf(item.group, item.name);
  const file = files[layer] ||= { chunks: [], size: 0 };
  const packed = pack(positions, tris, file.size);
  file.chunks.push(...packed.chunks);
  file.size += packed.size;
  kept += tris.length / 3;
  const { en, fr, stem, side } = item.en ? item : french(item);
  const cat = item.cat ?? categoryOf(item.group, item.name, layer);
  const i = parts.push({ id: item.name, en, fr, cat, layer, ...(item.src && { src: item.src }), ...(item.marks && { marks: item.marks }), mesh: packed.mesh }) - 1;
  for (const key of item.groups || [item.group, item.chain[1]]) join(members, key, i);
  if (side) join(pairs, `${item.group}|${stem}`, i);
  if (item.shared) shared.set(`${item.group}|${stem}`, item.shared);
});

// Ensembles : appareils, organes, et les paires gauche-droite.
const groups = [];
for (const [key, [en, fr]] of [...Object.entries(SYSTEMS), ...Object.entries(GROUPS), ...Object.entries(EXTRA_GROUPS)]) {
  const els = members.get(key);
  if (els?.length > 1 || (els && !parts.some(p => p.en === en))) groups.push({ id: key, en, fr, els });
}
for (const [key, els] of pairs) {
  if (els.length < 2) continue;
  const stem = key.split('|')[1];
  // Les pieces ajoutees portent deja le nom commun aux deux cotes.
  const known = shared.get(key);
  const en = known ? known[0] : stem.replace(/_+/g, ' ').trim();
  const fr = known ? known[1] : names.get(stem);
  if (fr && !groups.some(g => g.en === en) && !parts.some(p => p.en === en)) groups.push({ id: key, en, fr, els });
}

// Articulations de la silhouette : elles servent aux controles (audit_female.mjs).
const joints = Object.fromEntries(['hip', 'knee', 'ankle', 'shoulder', 'elbow', 'wrist'].map(k => [k, envelope.t[k].L.toArray().map((x, a) => +(x + offset[a]).toFixed(4))]));
const meta = { sex: 'f', outline: { joints }, parts, groups, files: {} };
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
