// Regions en detail, tirees du corps masculin complete : rien n'est ajoute, les pieces du corps entier sont reunies par region.
// usage : node build_regions.mjs   (apres build_complement.mjs ; relancer puis refaire les vignettes avec thumbs.py)
import fs from 'node:fs';
import path from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { MeshoptEncoder, pack } from './hra.mjs';
import { PATHS } from '../lib/paths.mjs';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const meta = JSON.parse(fs.readFileSync(path.join(PATHS.body, 'atlas.json'))), bins = {};
const group = en => new Set((meta.groups.find(g => g.en === en) || (() => { throw new Error(`Ensemble inconnu : ${en}`); })()).els);
const TINT = { 1: '#93332c', 2: '#ddd0b2', 3: '#a9c3c6', 4: '#d9cfb8', 5: '#b5332b', 6: '#3d5fb4', 7: '#e3c25a', 14: '#bb7c66' };

function decode(part) {
  const bytes = bins[part.layer] ||= new Uint8Array(fs.readFileSync(path.join(PATHS.body, meta.files[part.layer].name)));
  const m = part.mesh, packed = new Uint8Array(m.v * 8), raw = new Uint8Array(m.i * 4), positions = new Float32Array(m.v * 3);
  MeshoptDecoder.decodeVertexBuffer(packed, m.v, 8, bytes.subarray(m.vo, m.vo + m.vl));
  MeshoptDecoder.decodeIndexBuffer(raw, m.i, 4, bytes.subarray(m.io, m.io + m.il));
  const q = new Uint16Array(packed.buffer);
  for (let v = 0; v < m.v; v++) for (let a = 0; a < 3; a++) positions[v * 3 + a] = m.min[a] + (q[v * 4 + a] / 65535) * (m.max[a] - m.min[a]);
  return { positions, index: new Uint32Array(raw.buffer) };
}

// shell : enveloppe transparente a l'ouverture, pour voir dessous.
// frame : os qui bornent la region ; une piece en fait partie si 70 % de ses points y tombent. take : pieces prises en entier.
const REGIONS = [
  { id: 'main', fr: 'Main', sub: 'Os, muscles, ligaments, artères et nerfs (droite)', side: 'right', margin: [0.02, 0.012, 0.025], layers: [1, 2, 3, 5, 8],
    frame: /^right (first|second|third|fourth|fifth) metacarpal bone$|^right (scaphoid|lunate|triquetral|pisiform|trapezium|trapezoid|capitate|hamate)$|phalanx of right .*(thumb|finger)$/ },
  { id: 'pied', fr: 'Pied', sub: 'Os, muscles, ligaments, artères et nerfs (droit)', side: 'right', margin: [0.02, 0.03, 0.02], layers: [1, 2, 3, 5, 8],
    frame: /^right (talus|calcaneus|cuboid bone|(first|second|third|fourth|fifth) metatarsal bone)$|cuneiform bone$|phalanx of right .*toe$/ },
  { id: 'epaule', fr: 'Épaule', sub: 'Coiffe des rotateurs, capsule, plexus brachial (droite)', side: 'right', shell: /part of right deltoid$/,
    take: /^right (clavicle|scapula|humerus|supraspinatus|infraspinatus muscle|subscapularis|teres (major|minor)|subclavius|axillary (artery|vein)|suprascapular (artery|nerve)|axillary nerve|(anterior|posterior) circumflex humeral artery|thoraco-acromial artery)$|part of right deltoid$|^right (subacromial|subdeltoid|coracobrachial) bursa$|^right .*sternoclavicular|^right costoclavicular/, groups: ['right ligaments and capsule of shoulder', 'right brachial plexus'] },
  { id: 'hanche', fr: 'Hanche et bassin', sub: 'Capsule, ligaments, muscles fessiers et nerf sciatique (droite)', side: 'right', shell: /^right gluteus (maximus|medius)$/,
    take: /^(right hip bone|sacrum|right femur|pubic symphysis|interpubic disc)$|^right (gluteus (maximus|medius|minimus)|piriformis|gemellus (superior|inferior)|obturator (internus|externus)|quadratus femoris|sciatic nerve|superior gluteal (artery|nerve)|inferior gluteal artery|pudendal nerve|obturator (artery|nerve))$/, groups: ['right ligaments and capsule of hip', 'right ligaments of pelvis'] },
  { id: 'gorge', fr: 'Bouche, gorge et larynx', sub: 'Langue, pharynx, cartilages, thyroïde, glandes salivaires', shell: /^mandible$|^mucosa of nasal cavity$|^(left |right )?mylohyoid$/,
    take: /^(mandible|hyoid bone|thyroid cartilage|cricoid cartilage|tongue|soft palate|uvula of palate|epiglottis|thyroid gland|trachea|mucosa of nasal cavity)$|pharynx$|(arytenoid|corniculate) cartilage$|parathyroid gland$|(parotid|submandibular|sublingual) gland$|(parotid|submandibular) duct$|palatine tonsil$|(genioglossus|hyoglossus) muscle$|(mylohyoid|geniohyoid|stylohyoid|thyrohyoid)$|thyrohyoid ligament$|quadrangular membrane$|cricopharyngeal ligament$/, groups: ['muscles of pharynx', 'muscles of larynx'] },
  { id: 'tete', fr: 'Vaisseaux et nerfs de la tête', sub: 'Polygone de Willis, sinus veineux, nerfs crâniens', shell: /bone$|maxilla$|^ethmoid$|^vomer$|^mandible$/,
    take: /^(frontal|occipital|sphenoid) bone$|^(left|right) (parietal|temporal|zygomatic|nasal|palatine) bone$|^(left|right) maxilla$|^ethmoid$|^vomer$|^mandible$|optic (nerve|chiasm|tract)$/,
    groups: ['arteries of brain', 'dural venous sinuses', 'cranial nerves', 'dural folds', 'extraocular muscles'], without: /vagus|accessory nerve|anterior spinal artery/ },
  { id: 'colonne', fr: 'Colonne et nerfs spinaux', sub: 'Vertèbres, disques, ligaments, dure-mère et racines', shell: /^(?!intervertebral).*vertebra$|^(atlas|axis|sacrum)$/,
    take: /^(atlas|axis|sacrum|spinal dura|cauda equina|sacrococcygeal symphysis)$|(cervical|thoracic|lumbar) vertebra$|^coccyx|sympathetic trunk$|ganglia of sympathetic trunk$/, groups: ['ligaments of vertebral column', 'spinal nerve roots'] },
];

const file = path.join(PATHS.organs, 'organs.json'), catalog = JSON.parse(fs.readFileSync(file));
catalog.organs = catalog.organs.filter(o => !o.region);
for (const region of REGIONS) {
  const wanted = new Set((region.groups || []).flatMap(g => [...group(g)]));
  const other = region.side === 'right' ? /\bleft\b/ : /$^/;
  let box = null;
  if (region.frame) {
    box = { min: [9, 9, 9], max: [-9, -9, -9] };
    for (const p of meta.parts) if (region.frame.test(p.en) && !other.test(p.en)) for (let a = 0; a < 3; a++) { box.min[a] = Math.min(box.min[a], p.mesh.min[a] - region.margin[a]); box.max[a] = Math.max(box.max[a], p.mesh.max[a] + region.margin[a]); }
  }
  const parts = [], chunks = [];
  let size = 0, triangles = 0;
  meta.parts.forEach((part, i) => {
    if (other.test(part.en) || region.without?.test(part.en)) return;
    let inside = wanted.has(i) || region.take?.test(part.en), geometry = null;
    if (!inside && box && region.layers.includes(part.layer) && [0, 1, 2].every(a => part.mesh.max[a] > box.min[a] && part.mesh.min[a] < box.max[a])) {
      geometry = decode(part);
      let n = 0;
      for (let v = 0; v < part.mesh.v; v++) if ([0, 1, 2].every(a => geometry.positions[v * 3 + a] >= box.min[a] && geometry.positions[v * 3 + a] <= box.max[a])) n++;
      inside = n / part.mesh.v > 0.7;
    }
    if (!inside) return;
    const { positions, index } = geometry || decode(part), packed = pack(positions, index, size);
    parts.push({ id: part.id, en: part.en, fr: part.fr, group: part.x ? 'z' : 'bp', cat: part.cat, tint: TINT[part.cat] || TINT[14], color: [0.6, 0.45, 0.4], shell: !!region.shell?.test(part.en), layer: 0, mesh: packed.mesh });
    chunks.push(...packed.chunks);
    size += packed.size;
    triangles += index.length / 3;
  });
  if (parts.length < 20) throw new Error(`Region trop pauvre : ${region.id}`);
  fs.writeFileSync(path.join(PATHS.organs, `organ_${region.id}.bin`), Buffer.concat(chunks));
  catalog.organs.push({ id: region.id, region: 1, fr: region.fr, sub: region.sub, bytes: size, triangles, parts });
  console.log(region.id.padEnd(8), String(parts.length).padStart(4), 'pieces', String(Math.round(triangles)).padStart(8), 'triangles', (size / 1e6).toFixed(2), 'Mo');
}
// Ordre de la liste : organes, regions, puis anatomie feminine.
const rank = o => (o.sex === 'f' ? 2 : o.region ? 1 : 0);
catalog.organs.sort((a, b) => rank(a) - rank(b));
fs.writeFileSync(file, JSON.stringify(catalog));
