// Relations tirees du TEXTE des fiches musculaires (attaches, innervation), jamais de la proximite des maillages.
// Une relation absente veut dire "non citee ou non reconnue dans la fiche", pas "inexistante".

// Limites de mots valables avec les accents.
const word = source => new RegExp(`(?<![\\p{L}\\d])(?:${source})(?![\\p{L}])`, 'iu');

// Nom de l'os dans le modele (sans le cote) -> facon dont les fiches le citent.
const BONES = [
  ['humerus', 'humérus|épicondyle (?:médial|latéral)|deltoïdienne|sillon intertuberculaire|crête supra-(?:épi)?condylaire'],
  ['scapula', 'scapula|acromion|processus coracoïde|coracoïde|(?:supra|infra)-?glénoïdal|fosse (?:supra-épineuse|infra-épineuse|subscapulaire)'],
  ['clavicle', 'clavicule'],
  ['radius', 'radius'], ['ulna', "ulna|olécr[aâ]ne"],
  ['femur', 'fémur|trochanter|ligne âpre|crête intertrochantérique|tubercule de l[’\']adducteur|(?:condyle|épicondyle) (?:latéral|médial) du fémur'],
  ['tibia', 'tibia|tubérosité tibiale'], ['fibula', 'fibula'], ['patella', 'patella'],
  ['hip bone', 'os coxal|ilium|crête iliaque|épines? iliaques?|fosse iliaque|ischion|tubérosité ischiatique|épine ischiatique|pubis|crête pubienne|symphyse pubienne|foramen obturé'],
  ['sacrum', 'sacrum'],
  ['calcaneus', 'calcanéus'], ['navicular bone of foot', 'naviculaire'], ['cuboid bone', 'cuboïde'], ['medial cuneiform bone', 'cunéiforme médial'],
  ['mandible', 'mandibule'], ['maxilla', 'maxillaire'], ['zygomatic bone', 'os zygomatique|arcade zygomatique'],
  ['temporal bone', 'os temporal|du temporal|processus mastoïde|processus styloïde du temporal|fosse temporale'],
  ['occipital bone', 'occipital|lignes? nuchales?'], ['sphenoid bone', 'sphénoïde|ptérygoïde'], ['frontal bone', 'os frontal|du frontal'],
  ['hyoid bone', 'hyoïde'], ['thyroid cartilage', 'cartilage thyroïde'],
  ['body of sternum', 'corps du sternum'], ['manubrium', 'manubrium'], ['xiphoid process', 'processus xiphoïde'],
  ['atlas', 'atlas'], ['axis', 'axis'],
  ['pisiform', 'pisiforme'], ['hamate', 'hamatum'], ['scaphoid', 'scaphoïde'], ['capitate', 'capitatum'], ['trapezium', 'os trapèze|tubercule du trapèze'],
  ...['first', 'second', 'third', 'fourth', 'fifth'].flatMap((en, i) => [
    [`${en} metacarpal bone`, `${i ? `${i + 1}e` : '1er'} métacarpien|${['premier', 'deuxième', 'troisième', 'quatrième', 'cinquième'][i]} métacarpien`],
    [`${en} metatarsal bone`, `${i ? `${i + 1}e` : '1er'} métatarsien|${['premier', 'deuxième', 'troisième', 'quatrième', 'cinquième'][i]} métatarsien`]]),
  ['first rib', '(?:1re|première) côte'], ['second rib', '(?:2e|deuxième) côte'],
].map(([name, source]) => [name, word(source)]);

// Nerfs peripheriques : le modele n'en contient presque aucun, ils servent ici de fil entre les muscles.
const NERVES = [
  ['Nerf facial', 'facial'], ['Nerf mandibulaire', 'mandibulaire'], ['Nerf accessoire', 'accessoire'], ['Nerf hypoglosse', 'hypoglosse'],
  ['Nerf phrénique', 'phréniques?'], ['Nerf dorsal de la scapula', 'dorsal de la scapula'], ['Nerf thoracique long', 'thoracique long'],
  ['Nerf thoraco-dorsal', 'thoraco-dorsal'], ['Nerf suprascapulaire', 'suprascapulaire'], ['Nerfs subscapulaires', 'subscapulaires?'],
  ['Nerfs pectoraux', 'pectora(?:l|ux)'], ['Nerf axillaire', 'axillaire'], ['Nerf musculo-cutané', 'musculo-cutané'],
  ['Nerf radial', 'radial'], ['Nerf interosseux postérieur', 'interosseux postérieur'], ['Nerf médian', 'médian'],
  ['Nerf interosseux antérieur', 'interosseux antérieur'], ['Nerf ulnaire', 'ulnaire'],
  ['Nerfs intercostaux', 'intercostaux'], ['Nerf subcostal', 'subcostal'], ['Nerf ilio-hypogastrique', 'ilio-hypogastrique'], ['Nerf ilio-inguinal', 'ilio-inguinal'],
  ['Nerf fémoral', 'fémoral'], ['Nerf obturateur', 'obturateur'], ['Nerf glutéal supérieur', 'glutéal supérieur'], ['Nerf glutéal inférieur', 'glutéal inférieur'],
  ['Nerf sciatique', 'sciatique'], ['Nerf tibial', 'tibial'], ['Nerf fibulaire profond', 'fibulaire profond'], ['Nerf fibulaire superficiel', 'fibulaire superficiel'],
  ['Nerf plantaire médial', 'plantaire médial'], ['Nerf plantaire latéral', 'plantaire latéral'], ['Nerf pudendal', 'pudendal'], ['Nerf sous-occipital', 'sous-occipital'],
].map(([name, source]) => [name, word(source)]);

// Une attache a mi-distance d'un os n'est pas sur cet os.
const clean = text => (text || '').replace(/à mi-distance[^.;]*/gi, '');
const found = (list, text) => (text ? list.filter(([, re]) => re.test(text)).map(([name]) => name) : []);

// Le nerf du carre femoral n'est pas le nerf femoral, celui de l'obturateur interne n'est pas le nerf obturateur.
const nervesIn = text => found(NERVES, (text || '').replace(/nerf (?:du carré fémoral|de l[’']obturateur interne)/gi, ''));

export function muscleLinks(muscles) {
  return muscles.list.map(m => {
    const links = { nerves: nervesIn(m.nerve), origin: found(BONES, clean(m.origin)), insertion: found(BONES, clean(m.insertion)) };
    return Object.values(links).some(l => l.length) ? links : null;
  });
}
