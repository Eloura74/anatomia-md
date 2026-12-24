// Organes detailles du Human Reference Atlas (GLB) -> geometrie quantifiee et compressee, un fichier par organe.
// usage : node build_organs.mjs <3d-vh-[mf]-united.glb> <noms_organes_fr.tsv> <dossier sortie>
// Source : HuBMAP Human Reference Atlas, corps masculin et feminin v2.0, CC BY 4.0.
// Le fichier donne le sexe ; seuls les ensembles de ce sexe sont reconstruits, les autres sont conserves.
import fs from 'node:fs';
import path from 'node:path';
import { readGlb, readNames, splitName, pack, MeshoptSimplifier, MeshoptEncoder } from './hra.mjs';

const [glbFile, namesFile, outDir] = process.argv.slice(2);
await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
fs.mkdirSync(outDir, { recursive: true });

// Vaisseaux du fichier "blood_vasculature" rattaches a chaque organe.
const HEART_VESSELS = /(aortic_arch|ascending_aorta|brachiocephalic|left_common_carotid|left_subclavian|descending_aorta|anterior_descending|marginal_artery$|right_marginal|posterior_descending|diagonal_branch|coronary_artery|left_marginal|pulmonary_artery|pulmonary_trunk|cardiac_vein|coronary_sinus|vein_of_left_atrium|vein_of_left_ventricle|pulmonary_vein|superior_vena_cava|inferior_vena_cava)/;
const vessel = re => ({ group: 'VH_M_blood_vasculature', match: re });

const ORGANS = [
  // Les gros vaisseaux sont recoupes pres du coeur, comme sur une piece anatomique.
  { id: 'coeur', fr: 'Cœur', sub: 'Cavités, valves, coronaires et gros vaisseaux', take: [{ group: 'VH_M_heart' }, vessel(HEART_VESSELS)],
    trim: { core: 'VH_M_heart', below: 0.022, above: 0.062 } },
  { id: 'cerveau', fr: 'Cerveau', sub: 'Gyrus, noyaux et ventricules', take: [{ group: 'Allen_brain' }] },
  { id: 'reins', fr: 'Reins', sub: 'Cortex, pyramides, calices, uretères', take: [{ group: 'VH_M_upper_urinary_tract' }, vessel(/renal_(vein|artery)/)] },
  { id: 'foie', fr: 'Foie', sub: 'Segments, voies biliaires et vaisseaux', take: [{ group: 'VH_M_liver' }, { group: 'VH_M_gallbladder_' }, { group: 'VH_M_biliary_tree', match: /^(?!.*pancrea)/ }, vessel(/hepatic|portal|cystic|celiac/)] },
  { id: 'poumons', fr: 'Poumons', sub: 'Segments, bronches et larynx', take: [{ group: 'VH_M_lungs' }, { group: 'VH_M_tracheobronchial_tree' }, { group: 'VH_M_larynx' }, { group: 'VH_M_muscles_of_larynx' }] },
  { id: 'oeil', fr: 'Yeux', sub: 'Tuniques, cristallin, muscles et nerfs', take: [{ group: 'VH_M_eyes' }, { group: 'VH_M_muscles_of_eye' }, { group: 'VH_M_nerves_of_eye' }, vessel(/ophthalmic|opthalmic|retinal|ciliary/)] },
  { id: 'digestif', fr: 'Intestins', sub: 'Grêle, côlon, pancréas et vaisseaux mésentériques', take: [{ group: 'VH_M_small_intestine' }, { group: 'VH_M_colon' }, { group: 'VH_M_pancreas' }, { group: 'VH_M_biliary_tree', match: /pancrea/ }, vessel(/mesenteric|colic|ileocolic|sigmoid|rectal|marginal_artery_of|splenic_(vein|artery)/)] },
  { id: 'pelvis', fr: 'Vessie et prostate', sub: 'Appareil génital et bas appareil urinaire', take: [{ group: 'VH_M_urinary_bladder' }, { group: 'VH_M_urethra' }, { group: 'VH_M_prostate_gland' }, { group: 'VH_M_male_genital_duct' }] },
  { id: 'genou', fr: 'Genoux', sub: 'Os, cartilages, ménisques et ligaments', take: [{ group: 'VH_M_lower_limb' }, { group: 'VH_M_muscles_of_knee' }] },
  { id: 'rachis', fr: 'Moelle et rachis', sub: 'Segments médullaires et vertèbres', take: [{ group: 'VH_M_spinal_cord' }, { group: 'VH_M_vertebrae' }] },
  { id: 'rate', fr: 'Rate', sub: 'Faces et hile', take: [{ group: 'VH_M_spleen' }, vessel(/splenic/)] },
];

// Enveloppes affichees en transparence pour laisser voir l'interieur.
// Ensembles propres au corps feminin. Le reste (coeur, foie...) vient du corps masculin.
const FEMALE = [
  { id: 'uterus', fr: 'Utérus et ovaires', sub: 'Trompes, ligaments, vagin et vaisseaux', take: [{ group: 'VH_F_uterus' }, { group: 'VH_F_ovary' }, { group: 'VH_F_fallopian_tube' }, { group: 'VH_F_ligaments_of_uterus_and_ovaries' }, { group: 'VH_F_vagina' }, { group: 'VH_F_urinary_bladder' }, { group: 'VH_F_blood_vasculature', match: /uterine|internal_iliac|pudendal/ }] },
  { id: 'sein', fr: 'Sein', sub: 'Lobes, conduits lactifères, graisse', take: [{ group: 'VH_F_mammary_gland' }] },
  { id: 'placenta', fr: 'Placenta', sub: 'Plaques, amnios et cordon ombilical', take: [{ group: 'VH_F_placenta' }] },
  { id: 'bassin', fr: 'Bassin féminin', sub: 'Os coxaux, sacrum et coccyx', take: [{ group: 'VH_F_pelvis' }] },
];

const SHELL = /(_fat_|broad_ligament|mesosalpinx|mesovarium|amnion|uterovesical_pouch|liver_capsule|kidney_capsule|diaphragmatic_surface$|outer_cortex_of_kidney|renal_column|dura_mater|sclera|bulbar_conjunctiva|palpebral_conjunctiva|cornea$|vitreous_humor|aqueous_humor|tracheal_cartilage$|cervical_vertebra|thoracic_vertebra|lumbar_vertebra)/;

const { found, geometry, color } = readGlb(glbFile);

// ---------------- Noms francais
const names = readNames(namesFile);
const missing = new Set();
function french(name, group) {
  const { stem, side, mark } = splitName(name, group);
  let fr = names.get(stem);
  if (!fr) { missing.add(stem); fr = ''; }
  const suffix = (side ? ` (${side === 'L' ? 'gauche' : 'droite'})` : '') + (mark ? ` ${mark}` : '');
  const en = stem.replace(/_+/g, ' ').trim() + (side ? (side === 'L' ? ' (left)' : ' (right)') : '') + (mark ? ` ${mark}` : '');
  return { en, fr: fr ? fr + suffix.replace(' (droite)', ' (côté droit)').replace(' (gauche)', ' (côté gauche)') : '' };
}

// ---------------- Conversion
const female = found.some(item => item.group.startsWith('VH_F_'));
const target = path.join(outDir, 'organs.json');
const previous = fs.existsSync(target) ? JSON.parse(fs.readFileSync(target, 'utf8')).organs : [];
const catalog = { organs: previous.filter(o => (o.sex === 'f') !== female) };
for (const organ of female ? FEMALE : ORGANS) {
  const chunks = [], parts = [];
  let size = 0, triangles = 0;
  let window_ = null;
  if (organ.trim) {
    let low = Infinity, high = -Infinity;
    for (const item of found) if (item.group === organ.trim.core) {
      const { positions } = geometry(item.node);
      for (let v = 1; v < positions.length; v += 3) { low = Math.min(low, positions[v]); high = Math.max(high, positions[v]); }
    }
    window_ = [low - organ.trim.below, high + organ.trim.above];
  }
  for (const item of found) {
    if (!organ.take.some(t => t.group === item.group && (!t.match || t.match.test(item.name)))) continue;
    let { positions, indices } = geometry(item.node);
    if (window_ && item.group === 'VH_M_blood_vasculature') {
      const keep = [];
      for (let t = 0; t < indices.length; t += 3) {
        const y = (positions[indices[t] * 3 + 1] + positions[indices[t + 1] * 3 + 1] + positions[indices[t + 2] * 3 + 1]) / 3;
        if (y >= window_[0] && y <= window_[1]) keep.push(indices[t], indices[t + 1], indices[t + 2]);
      }
      indices = new Uint32Array(keep);
    }
    if (indices.length < 30) continue;
    // Retrait des seuls triangles redondants : ecart limite a 0,01 mm.
    const [simple] = MeshoptSimplifier.simplify(indices, positions, 3, Math.min(indices.length, 900), 0.00001, ['ErrorAbsolute']);
    const tris = new Uint32Array(simple);
    if (!tris.length) continue;
    const packed = pack(positions, tris, size);
    parts.push({
      id: item.name, ...french(item.name, item.group), group: item.group, color: color(item.node),
      shell: SHELL.test(item.name), layer: 0, mesh: packed.mesh,
    });
    chunks.push(...packed.chunks);
    size += packed.size;
    triangles += tris.length / 3;
  }
  if (!parts.length) throw new Error('Organe vide : ' + organ.id);
  fs.writeFileSync(path.join(outDir, `organ_${organ.id}.bin`), Buffer.concat(chunks));
  catalog.organs.push({ id: organ.id, ...(female && { sex: 'f' }), fr: organ.fr, sub: organ.sub, bytes: size, triangles, parts });
  console.log(organ.id.padEnd(10), String(parts.length).padStart(4), 'pieces', String(triangles).padStart(8), 'triangles', (size / 1e6).toFixed(2), 'Mo');
}
catalog.organs.sort((a, b) => (a.sex === 'f') - (b.sex === 'f'));
fs.writeFileSync(target, JSON.stringify(catalog));
console.log('noms sans traduction :', missing.size);
if (process.env.LIST_MISSING) console.log([...missing].join('\n'));
