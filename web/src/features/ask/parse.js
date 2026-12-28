// Comprendre une question d'anatomie posee en francais. Regles simples et verifiables, sans reseau ni modele de langage :
// on reconnait une structure du modele, un nerf ou un mouvement, puis la rubrique demandee. Rien n'est devine :
// ce qui n'est pas compris est rendu tel quel, et la reponse est toujours une phrase deja presente dans les fiches.
import { fold } from '../../core/text.js';

const LITTLE = new Set('le la les l un une des du de d au aux a en et ou qu que qui quel quels quelle quelles est sont ce cet cette ces se s il elle ils elles on y dans sur sous par pour avec son sa ses mon ma mes me moi nous vous t'.split(' '));
const SIDES = /^(droite?s?|gauches?)$/;
// Anciens noms francais, encore courants, vers ceux employes dans l'application.
const OLD = { rotule: 'patella', omoplate: 'scapula', cubitus: 'ulna', perone: 'fibula', cubital: 'ulnaire', fessier: 'gluteal', fessiers: 'gluteal', peronier: 'fibulaire', peroniers: 'fibulaire', crural: 'femoral' };
// Le sens courant d'un mot seul, quand plusieurs structures le portent ; les autres restent proposees.
const USUAL = { thyroide: 'glande', biceps: 'brachial', triceps: 'brachial', surrenale: 'glande' };
const singular = word => (word.length > 4 && /[sx]$/.test(word) && !/(us|is|os|as|ax|ex|ix|ux|ps)$/.test(word) ? word.slice(0, -1) : word);
export const wordsOf = text => fold(text).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
const bare = (text, sides = false) => wordsOf(text).filter(w => !LITTLE.has(w) && (sides || !SIDES.test(w))).map(w => singular(OLD[w] || w));

// Une lettre de trop, de moins, ou differente.
export function near(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, faults = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++faults > 1) return false;
    if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++; }
  }
  return faults + (a.length - i) + (b.length - j) <= 1;
}

const INTENTS = [
  ['symptom', /\bj ?ai mal\b|\bdouleurs?\b|\bmal (?:au|aux|a la|a l|de)\b|\bsouffre\b|\bsymptom|\btraitement|\bsoign|\bmedicament|\bdiagnos|\bguer(?:ir|ison)|\bgrave\b|\bbless/],
  ['nerves', /\binnerv|\bnerfs?\b|\bcommande/],
  ['variants', /\bvariations?\b|\bvariantes?\b/],
  ['arteries', /\barter|\birrigu|\bvascularis/],
  ['veins', /\bveines?\b|\bveineu|\bdrain/],
  ['origin', /\borigines?\b|\bnait\b|\bnaissent\b/],
  ['insertion', /\btermin|\binsertions?\b/],
  ['attach', /\battach|\binser(?:e|ent|er)\b|\bfix(?:e|ent|es)\b/],
  ['near', /\bvoisin|\bautour\b|\btouche|\ba cote\b|\bproches?\b|\bentour|\brapports?\b/],
  ['where', /\bou (?:est|se|sont)\b|\bsitu|\bemplacement\b|\blocalis/],
  ['clinic', /\bcliniques?\b|\bmaladies?\b|\bpathologi/],
  ['role', /\broles?\b|\bfonctions?\b|\bser(?:t|vent)\b|\bactions?\b|\bfai(?:t|re)\b|\butil/],
];
const NOISE = /^(muscles?|nerfs?|arteres?|veines?|innerv\w*|commande\w*|irrigu\w*|vascularis\w*|drain\w*|origines?|nait|naissent|termin\w*|insertions?|insere\w*|attach\w*|fixe\w*|voisin\w*|autour|touche\w*|cote|proches?|entour\w*|rapports?|trouve\w*|situ\w*|emplacement|localis\w*|cliniques?|maladies?|pathologi\w*|roles?|fonctions?|sert|servent|actions?|fait|faire|utile\w*|montre\w*|voir|dis|explique\w*|parle\w*|definition|quoi|comment|pourquoi|combien|variations?|variantes?|structures?|corps|c|n|pas|plus|os)$/;

// ---- Mouvements : verbe et segment, lus de la meme facon dans la question et dans l'action ecrite sur la fiche
// Les participes (« genou fléchi ») decrivent une position, pas une action : ils ne comptent pas.
const MOVES = [
  ['flexion plantaire', /flexions? plantaires?/, 'cheville'], ['flexion dorsale', /flexions? dorsales?|fléchi(?:t|ssent|r) (?:le pied )?(?:en )?dorsal\p{L}*|flechi(?:t|ssent|r) le pied en dorsal\p{L}*/, 'cheville'],
  ['flexion', /pli(?:e|ent|er)|fl[ée]chi(?:t|ssent|r)|flexions?|fl[ée]chisseurs?/], ['extension', /[ée]ten(?:d|dent|dre)|ten(?:d|dent|dre)|extensions?|extenseurs?/],
  ['abduction', /abduct\p{L}+|[ée]cart(?:e|ent|er)/], ['adduction', /adduct\p{L}+/],
  ['pronation', /pronat\p{L}+/, 'avantbras'], ['supination', /supinat\p{L}+/, 'avantbras'],
  ['rotation médiale', /rotations? (?:m[ée]diale|interne)s?|tourn(?:e|ent|er)(?: la| le| l)?(?: \p{L}+)? en dedans/], ['rotation latérale', /rotations? (?:lat[ée]rale|externe)s?|tourn(?:e|ent|er)(?: la| le| l)?(?: \p{L}+)? en dehors/],
  ['élévation', /[ée]l[èe]v(?:e|ent)(?![\p{L}])|[ée]lever|[ée]l[ée]vations?|l[èe]v(?:e|ent)|lever/], ['abaissement', /abaiss(?:e|ent|er|ement|eurs?)/],
  ['inclinaison', /inclin(?:e|ent|er|aison)/],
].map(([name, re, own]) => [name, re.source, own]);
const EVERY = new RegExp(MOVES.map(([, source]) => `(?<![\\p{L}])(?:${source})(?![\\p{L}])`).map(s => `(${s})`).join('|'), 'giu');
const PLACES = [
  ['coude', /coude|avantbras/], ['poignet', /poignet|main(?!t)/], ['pouce', /pouce/], ['doigts', /doigt|phalange|(?<!\p{L})index/u], ['epaule', /[ée]paule|(?<!\p{L})bras|hum[ée]rus/u],
  ['hanche', /hanche|cuisse/], ['genou', /genou|jambe/], ['cheville', /cheville|(?<!\p{L})pieds?(?!\p{L})/u], ['orteils', /orteil/],
  ['tete', /t[êe]te/], ['cou', /(?<!\p{L})cou(?!\p{L})|cervical/u], ['rachis', /rachis|tronc|colonne|(?<!\p{L})dos(?!\p{L})/u], ['mandibule', /mandibule|m[âa]choire/], ['cotes', /c[ôo]tes(?!\p{L})/u],
  ['paupiere', /paupi[èe]re/], ['sourcil', /sourcil/], ['levre', /l[èe]vre/], ['scapula', /scapula|omoplate/], ['larynx', /larynx/], ['hyoide', /hyo[ïi]de/], ['bassin', /bassin/],
];
const NAMES = { epaule: 'l’épaule', coude: 'le coude', poignet: 'le poignet', pouce: 'le pouce', doigts: 'les doigts', hanche: 'la hanche', genou: 'le genou', cheville: 'la cheville', orteils: 'les orteils', tete: 'la tête', cou: 'le cou', rachis: 'le rachis', mandibule: 'la mandibule', cotes: 'les côtes', paupiere: 'la paupière', sourcil: 'le sourcil', levre: 'la lèvre', scapula: 'la scapula', larynx: 'le larynx', hyoide: 'l’os hyoïde', bassin: 'le bassin', avantbras: 'l’avant-bras' };

const placesIn = text => PLACES.filter(([, re]) => re.test(text)).map(([name]) => name);

// [mouvement, segments] de chaque verbe. Un verbe sans complement prend celui du verbe suivant : « fléchit et incline le poignet ».
export function movesIn(text) {
  const found = [];
  for (const clause of text.replace(/avant-bras/gi, 'avantbras').replace(/[’']/g, ' ').split(/[.;:]/)) {
    const hits = [...clause.matchAll(EVERY)], local = [];
    hits.forEach((hit, n) => {
      const kind = hit.slice(1).findIndex(Boolean), [name, , own] = MOVES[kind];
      // Le segment suit le verbe ; pour « du coude, la flexion », il peut aussi le preceder.
      const after = clause.slice(hit.index + (own ? 0 : hit[0].length), hits[n + 1]?.index), inside = placesIn(hit[0]);
      local.push([name, own ? [own] : [...inside, ...placesIn(after)]]);
    });
    for (let n = local.length - 2; n >= 0; n--) if (!local[n][1].length) local[n][1] = local[n + 1][1];
    found.push(...local);
  }
  return found;
}
export const movementTitle = (move, place) => (['pronation', 'supination', 'flexion plantaire', 'flexion dorsale'].includes(move) || !place ? `${move[0].toUpperCase()}${move.slice(1)}` : `${move[0].toUpperCase()}${move.slice(1)} : ${NAMES[place] || place}`);

// Les fiches des muscles de la main et du pied disent toutes « phalange » : le nom du muscle les departage.
const FOOT = /foot|hallucis|plantar|accessorius|digitorum (?:longus|brevis)|digiti minimi brevis of foot|peroneus|fibularis/;
export function musclesMoving(list, move, place) {
  return list.filter(({ name, action }) => {
    if (!action || (place === 'doigts' && FOOT.test(name)) || (place === 'orteils' && !FOOT.test(name))) return false;
    return movesIn(action).some(([m, places]) => m === move && (!place || places.includes(place)));
  });
}

// ---- La question
// names : [{ words, key }] prepares par vocabulary() ; nerves : noms des nerfs cites dans les fiches.
export function vocabulary(items, nerves = []) {
  const names = [], known = new Set(nerves.flatMap(n => bare(n)));
  for (const { key, text } of items) {
    // « Muscle deltoïde » se demande aussi « deltoïde ».
    // « Droit » est un cote dans « fémur droit », un nom dans « droit de l'abdomen » : le nom anglais tranche.
    const all = bare(text || '', true), last = /\b(?:left|right)\b/.test(key) ? all.findLastIndex(w => SIDES.test(w)) : -1;
    if (last >= 0) all.splice(last, 1);
    const words = all.length > 1 ? all.filter(w => w !== 'muscle') : all;
    if (!words.length) continue;
    names.push({ key, words });
    for (const w of words) known.add(w);
  }
  return { names, known };
}

export function parse(question, { names, known }, nerves) {
  const plain = ` ${wordsOf(question).join(' ')} `, side = /\bgauche/.test(plain) ? 'left' : 'right';
  const intent = INTENTS.find(([, re]) => re.test(plain))?.[0] || 'what';
  if (intent === 'symptom') return { intent, side };
  // Mots utiles, corriges d'une lettre quand le mot n'existe pas dans l'application.
  const spell = w => (known.has(w) || w.length < 5 || NOISE.test(w) ? w : [...known].find(k => k.length > 4 && near(w, k)) || w);
  const words = bare(question, true).map(spell);

  let nerve = null;
  for (const name of nerves) {
    const own = bare(name).filter(w => w !== 'nerf');
    if (own.every(w => words.includes(w)) && /\bnerf/.test(plain) && (!nerve || own.length > nerve.size)) nerve = { name, size: own.length };
  }
  if (nerve) return { intent: 'nerve', nerve: nerve.name, side };

  const [move, places] = movesIn(question.toLowerCase())[0] || [];
  if (move && /\bmuscles?\b|\bqu(?:i|oi)\b|\bquels?\b|\bles? (?:flechisseurs|extenseurs|adducteurs|abducteurs|rotateurs)\b|^ *(?:flex|exten|abduc|adduc|prona|supina|rota|eleva)/.test(plain)
    && !/\b(?:long|court|grand|petit|moyen|superficiel|profond|carre|rond|supinateur|pronateur)\b/.test(plain)) return { intent: 'movement', move, place: places[0] || placesIn(question.toLowerCase())[0] || null, side };

  // La structure : le nom le plus long dont tous les mots sont dans la question.
  const asked = words.filter(w => !NOISE.test(w) && !SIDES.test(w));
  let best = null;
  for (const { key, words: own } of names) {
    if (!own.every(w => words.includes(w))) continue;
    const score = own.length * 10 - (own.every(w => NOISE.test(w)) ? 100 : 0);
    if (score > 0 && (!best || score > best.score)) best = { key, score };
  }
  // Sinon un nom dont la question ne donne qu'une partie : « le biceps ». Le plus court l'emporte.
  let others = [], absent = '';
  if (!best && asked.length) {
    const usual = USUAL[asked[0]];
    others = names.filter(n => asked.every(w => n.words.includes(w)))
      .map(n => ({ key: n.key, score: 1 / n.words.length + (asked.length === 1 && n.words.includes(usual) && n.words.length === 2 ? 1 : 0) })).sort((a, b) => b.score - a.score);
    best = others.shift();
    // Le sens courant n'existe pas dans ce corps (la glande thyroide, par exemple) : il faut le dire.
    if (best && usual && asked.length === 1 && best.score <= 1) absent = usual === 'glande' ? `${usual} ${asked[0]}` : `${asked[0]} ${usual}`;
  }
  return best ? { intent, key: best.key, others: others.slice(0, 5).map(o => o.key), absent, side } : { intent: 'unknown', words: asked, side };
}
