// Contenu pedagogique : fiches, visites et corrections documentees des noms de la source.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PATHS } from './paths.mjs';
import { baseName } from '../../web/src/core/text.js';

export { baseName };

const lines = async name => (await readFile(path.join(PATHS.lexique, name), 'utf8')).split(/\r?\n/).filter(l => !l.startsWith(';'));

export async function cards() {
  const out = new Map();
  let key = null;
  for (const line of await lines('fiches_fr.txt')) {
    if (line.startsWith('@')) out.set(key = line.slice(1).trim(), []);
    else if (key && line.trim()) out.get(key).push(line);
  }
  return Object.fromEntries([...out].map(([k, v]) => [k, v.join('\n')]));
}

// Sources modernes auxquelles des fiches de muscles ont ete comparees (ligne `+ cle`).
const ELSEVIER = 'https://www.elsevier.com/resources/anatomy/muscular-system/';
const TTUHSC = 'https://anatomy.ttuhscep.edu/anatomytables/';
export const CHECKS = {
  ttu: ['Tables anatomiques, Texas Tech', `${TTUHSC}muscles_alpha.html`],
  ttuMembreSup: ['Tables du membre supérieur, Texas Tech', `${TTUHSC}muscles_upperlimb.html`],
  nasal: ['Elsevier, muscle nasal', `${ELSEVIER}muscles-of-head/nasalis-muscle/21380`],
  elevateurs: ['Radiopaedia, élévateurs des côtes', 'https://www.radiopaedia.org/articles/levator-costarum-muscle?lang=us'],
  intertransversaires: ['Radiopaedia, intertransversaires', 'https://www.radiopaedia.org/articles/intertransversarii-muscle-group?lang=us'],
  diaphragme: ['StatPearls, diaphragme', 'https://www.ncbi.nlm.nih.gov/books/NBK519558/'],
  longpalmaire: ['Elsevier, long palmaire', 'https://elsevier.com/resources/anatomy/muscular-system/muscles-of-upper-limb/palmaris-longus-muscle/20264'],
  courtflechisseur: ['Radiopaedia, court fléchisseur du pouce', 'https://radiopaedia.org/articles/flexor-pollicis-brevis-muscle'],
  thenar: ['Elsevier, court fléchisseur du pouce', `${ELSEVIER}muscles-of-upper-limb/flexor-pollicis-brevis/22001`],
  ulnaire: ['StatPearls, nerf ulnaire', 'https://www.ncbi.nlm.nih.gov/books/NBK499892/'],
  adducteurs: ['Rotation par les adducteurs : désaccord entre auteurs', 'https://informahealthcare.com/doi/abs/10.1080/09593980600927385'],
  lombricaux: ['Radiopaedia, lombricaux de la main', 'https://radiopaedia.org/articles/34470'],
  fibulaire3: ['Elsevier, troisième fibulaire', `${ELSEVIER}muscles-of-lower-limb/fibularis-tertius-muscle/24675`],
  parasternaux: ['The Journal of Physiology, intercostaux parasternaux', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2342592'],
  dentelesPost: ['Clinical Anatomy 2001, dentelés postérieurs', 'https://pubmed.ncbi.nlm.nih.gov/11424195/'],
  obliqueExterne: ['Kenhub, oblique externe', 'https://www.kenhub.com/en/library/anatomy/external-abdominal-oblique-muscle'],
  obliqueInterne: ['Kenhub, oblique interne', 'https://www.kenhub.com/en/library/anatomy/internal-abdominal-oblique-muscle'],
  transverse: ['Kenhub, transverse de l’abdomen', 'https://www.kenhub.com/en/library/anatomy/transversus-abdominis-muscle'],
  paroiNerfs: ['StatPearls, paroi abdominale', 'https://ncbi.nlm.nih.gov/sites/books/NBK556034/'],
  ttuDos: ['Tables du dos, Texas Tech', `${TTUHSC}muscles_back.html`],
  statDos: ['StatPearls, muscles du dos', 'https://www.ncbi.nlm.nih.gov/sites/books/NBK537074/'],
  statThorax: ['StatPearls, muscles du thorax', 'https://www.ncbi.nlm.nih.gov/books/NBK538321/'],
  statIliaque: ['StatPearls, ilio-psoas', 'https://www.ncbi.nlm.nih.gov/sites/books/NBK531508/'],
  kenInfrahyoid: ['Kenhub, muscles infra-hyoïdiens', 'https://www.kenhub.com/en/library/anatomy/infrahyoid-muscles'],
  kenSphincter: ['Kenhub, sphincter externe de l’anus', 'https://www.kenhub.com/en/library/anatomy/external-anal-sphincter'],
  kenObturateur: ['Kenhub, obturateur externe', 'https://www.kenhub.com/en/library/anatomy/obturator-externus-muscle'],
  kenLongCou: ['Kenhub, long du cou', 'https://www.kenhub.com/en/library/anatomy/longus-colli-muscle'],
  radLongCou: ['Radiopaedia, long du cou', 'https://radiopaedia.org/articles/longus-colli-muscle?lang=us'],
  teachScaleneAnt: ['TeachMeAnatomy, scalène antérieur', 'https://teachmeanatomy.info/encyclopaedia/a/anterior-scalene/'],
  teachScalenePost: ['TeachMeAnatomy, scalène postérieur', 'https://teachmeanatomy.info/encyclopaedia/p/posterior-scalene/'],
  kenPlantaire: ['Kenhub, plantaire', 'https://www.kenhub.com/en/library/anatomy/plantaris-muscle'],
};

// Atlas musculaire de l'Universite de Washington : une page par muscle (cle `uw:page`).
for (const page of `abductor-pollicis-brevis abductor-pollicis-longus anconeus biceps-brachii brachialis brachioradialis
  coracobrachialis deltoid extensor-carpi-radialis-brevis extensor-carpi-radialis-longus extensor-carpi-ulnaris extensor-digiti-minimi
  extensor-digitorum extensor-digitorum-longus extensor-hallucis-longus extensor-indicis extensor-pollicis-brevis extensor-pollicis-longus
  flexor-carpi-radialis flexor-carpi-ulnaris flexor-digiti-minimi-brevis flexor-digitorum-longus flexor-digitorum-profundus
  flexor-digitorum-superficialis flexor-hallucis-longus flexor-pollicis-longus gastrocnemius gluteus-maximus gluteus-medius infraspinatus
  latissimus-dorsi levator-scapulae opponens-pollicis pectoralis-minor peroneus-brevis peroneus-longus plantaris popliteus
  pronator-quadratus pronator-teres psoas rhomboid-major-and-minor serratus-anterior soleus subscapularis supinator supraspinatus
  teres-major teres-minor tibialis-anterior tibialis-posterior trapezius triceps-brachii
  pectoralis-major iliacus tensor-fascia-lata sartorius rectus-femoris vastus-lateralis vastus-medialis vastus-intermedius
  gracilis pectineus gluteus-minimus piriformis obturator-externus adductor-brevis adductor-longus adductor-magnus`.split(/\s+/)) {
  CHECKS[`uw:${page}`] = ['Atlas musculaire, Université de Washington', `https://rad.uw.edu/muscle-atlas/${page}`];
}

// Fiches des muscles : une entree par muscle, rattachee aux noms anglais des pieces (sans left / right).
const FIELDS = { O: 'origin', T: 'insertion', N: 'nerve', A: 'action', R: 'note' };
export async function muscles() {
  const list = [], index = {};
  let current = null;
  for (const line of await lines('muscles_fr.txt')) {
    if (line.startsWith('@')) {
      const names = line.slice(1).split('|').map(n => n.trim());
      list.push(current = { name: names[0], title: '' });
      for (const name of names) {
        assert.ok(!(name in index), `muscle decrit deux fois : ${name}`);
        index[name] = list.length - 1;
      }
    } else if (line.startsWith('=')) current.title = line.slice(1).trim();
    else if (line.startsWith('>')) current.url = `https://theodora.com/anatomy/${line.slice(1).trim()}.html`;
    else if (line.startsWith('+')) {
      const source = CHECKS[line.slice(1).trim()];
      assert.ok(current && source, `source de muscle inconnue : ${line}`);
      (current.checks ||= []).push(source);
    } else if (line.trim()) {
      const field = FIELDS[line[0]];
      assert.ok(current && field && line[1] === ' ', `ligne de muscle illisible : ${line}`);
      current[field] = line.slice(2).trim();
    }
  }
  return { list, index };
}

// Fiches d'anatomie (os, vaisseaux, nerfs, organes), rattachees aux noms anglais sans left / right :
// `@` liste des noms exacts, `@~` expression reguliere. Un nom exact prime sur une expression.
const PARTS = { D: 'what', S: 'where', F: 'role', P: 'marks', C: 'clinic' };

export async function anatomy(names) {
  const bases = [...new Set([...names].map(baseName))].sort();
  const sections = JSON.parse(await readFile(path.join(PATHS.lexique, 'sources_anatomie.json'), 'utf8'));
  const list = [], exact = new Map(), rules = [];
  let current = null;
  for (const line of await lines('anatomie_fr.txt')) {
    if (line.startsWith('@~')) rules.push([new RegExp(line.slice(2).trim()), list.push(current = {}) - 1]);
    else if (line.startsWith('@')) {
      const at = list.push(current = {}) - 1;
      for (const name of line.slice(1).split('|').map(n => n.trim())) {
        assert.ok(!exact.has(name), `fiche en double : ${name}`);
        exact.set(name, at);
      }
    } else if (line.startsWith('>')) {
      const section = line.slice(1).trim(), slug = sections[section];
      assert.ok(slug, `section inconnue : ${section}`);
      current.book = [section, slug];
    } else if (line.startsWith('U ')) current.uberon = line.slice(2).trim();
    else if (line.trim()) {
      const field = PARTS[line[0]];
      assert.ok(current && field && line[1] === ' ', `ligne de fiche illisible : ${line}`);
      (current[field] ||= []).push(line.slice(2).trim());
    }
  }
  const index = {}, used = new Set();
  for (const name of bases) {
    const at = exact.has(name) ? exact.get(name) : rules.find(([pattern]) => pattern.test(name))?.[1];
    if (at === undefined) continue;
    index[name] = at;
    used.add(at);
  }
  for (const [at, card] of list.entries()) assert.ok(card.what && (card.book || card.uberon || card.what), `fiche vide ${at}`);
  const unused = [...exact].filter(([name]) => !bases.includes(name)).map(([name]) => name);
  return { list, index, unused, orphans: list.map((c, at) => (used.has(at) ? null : c.what[0])).filter(Boolean) };
}

// Ensembles de la source dont la geometrie est incomplete ou incoherente (par exemple "right atrium"
// ne contient que la valve tricuspide) : ils ne sont pas proposes.
export const INCOMPLETE = new Set(['right atrium', 'left atrium', 'right ventricle', 'left ventricle', 'myocardium']);
const NO_CHAMBER = 'Les parois des cavités ne sont pas séparées dans ce modèle : la paroi du cœur est montrée';
// Intitules des visites absents de la version 3.0 du jeu : equivalent disponible et avertissement.
const FALLBACK = {
  'right atrium': ['wall of heart', NO_CHAMBER],
  'left atrium': ['wall of heart', NO_CHAMBER],
  'right ventricle': ['wall of heart', NO_CHAMBER],
  'left ventricle': ['wall of heart', NO_CHAMBER],
  'pulmonary trunk': ['pulmonary artery', 'Le modèle regroupe les artères pulmonaires'],
  'right superior pulmonary vein': ['pulmonary vein', 'Le modèle regroupe les veines pulmonaires'],
  cecum: ['colon', "Le modèle présente le côlon d'un seul bloc"],
  'ascending colon': ['colon', "Le modèle présente le côlon d'un seul bloc"],
  'transverse colon': ['colon', "Le modèle présente le côlon d'un seul bloc"],
  'descending colon': ['colon', "Le modèle présente le côlon d'un seul bloc"],
  'right main bronchus': ['bronchus', "Le modèle présente les bronches d'un seul bloc"],
  'right bronchial tree': ['bronchus', "Le modèle présente les bronches d'un seul bloc"],
};

export async function tours(names) {
  const out = [];
  for (const line of await lines('visites_fr.txt')) {
    if (line.startsWith('@')) out.push({ title: line.slice(1).trim(), source: '', steps: [] });
    else if (line.startsWith('=')) out.at(-1).source = line.slice(1).trim();
    else if (line.includes('|')) {
      let [wanted, ...rest] = line.split('|').map(p => p.trim());
      // La bouche de la source est un ensemble de muscles de la face : montrer les dents et gencives.
      if (wanted === 'mouth') wanted = [...[...names].filter(n => n.endsWith(' tooth')).sort(), 'gingiva'].join(';');
      let found = wanted.split(';').filter(n => names.has(n)), note = '';
      if (!found.length) {
        const [other, why] = FALLBACK[wanted.split(';')[0]] || ['', 'Structure absente de ce modèle'];
        note = why;
        found = names.has(other) ? [other] : [];
      }
      out.at(-1).steps.push({ names: found, text: rest.join('|'), note });
    }
  }
  return out;
}

// Animations de physiologie : textes et sources. Le mouvement est decrit dans le code (features/physiology/).
export async function physiology(file = 'physiologie_fr.txt') {
  const out = [];
  for (const line of await lines(file)) {
    if (line.startsWith('@')) {
      const [id, title] = line.slice(1).split('|').map(p => p.trim());
      out.push({ id, title, source: '', url: '', phases: [] });
    } else if (line.startsWith('=')) out.at(-1).source = line.slice(1).trim();
    else if (line.startsWith('>')) out.at(-1).url = line.slice(1).trim();
    // * Titre | texte : rubrique « Comprendre ». ? question | juste | faux | faux | instant | explication
    else if (line.startsWith('*')) { const [title, ...text] = line.slice(1).split('|').map(p => p.trim()); (out.at(-1).facts ||= []).push({ title, text: text.join('|') }); }
    else if (line.startsWith('?')) {
      const [question, right, a, b, at, why] = line.slice(1).split('|').map(p => p.trim());
      if (!why || !Number.isFinite(Number(at))) throw new Error(`Question incomplete : ${line}`);
      (out.at(-1).quiz ||= []).push({ question, right, wrong: [a, b], at: Number(at), why });
    }
    else if (line.startsWith('+')) out.at(-1).phases.at(-1).source = line.slice(1).trim(); // source propre a cette etape
    else if (line.includes('|')) {
      const [id, title, ...text] = line.split('|').map(p => p.trim());
      out.at(-1).phases.push({ id, title, text: text.join('|') });
    }
  }
  return out;
}

// Vascularisation, innervation, variations : une fiche par expression reguliere, avec sa source.
export async function supplies(names) {
  const FIELDS = { A: 'arteries', V: 'veins', N: 'nerves', X: 'variants' }, out = [];
  for (const line of await lines('vaisseaux_nerfs_fr.txt')) {
    if (!line.trim()) continue;
    const kind = line[0], text = line.slice(1).trim();
    if (kind === '@') out.push({ match: text });
    else if (kind === '=') { const [source, url] = text.split('|').map(p => p.trim()); assert.ok(/^https:/.test(url), `source sans adresse : ${line}`); Object.assign(out.at(-1), { source, url }); }
    else { assert.ok(FIELDS[kind] && line[1] === ' ', `ligne illisible : ${line}`); out.at(-1)[FIELDS[kind]] = text; }
  }
  for (const card of out) { assert.ok(card.url, `sans source : ${card.match}`); assert.ok(names.some(n => new RegExp(card.match).test(n)), `aucune structure : ${card.match}`); }
  return out;
}

// Tutoriel : chapitres et etapes (textes seulement).
export async function tutorial() {
  const out = [];
  for (const line of await lines('tutoriel_fr.txt')) {
    const parts = line.replace(/^@/, '').split('|').map(p => p.trim());
    if (line.startsWith('@')) out.push({ id: parts[0], title: parts[1], steps: [] });
    else if (parts.length === 3) out.at(-1).steps.push({ id: parts[0], title: parts[1], text: parts[2] });
  }
  return out;
}

// Parcours d'apprentissage : une liste de structures et d'animations. La construction echoue si un nom n'existe pas.
export async function paths(names, animations) {
  const out = [];
  for (const line of await lines('parcours_fr.txt')) {
    if (line.startsWith('@')) {
      const [id, title] = line.slice(1).split('|').map(p => p.trim());
      out.push({ id, title, goal: '', animations: [], structures: [] });
    } else if (line.startsWith('=')) out.at(-1).goal = line.slice(1).trim();
    else if (line.startsWith('*')) out.at(-1).animations = line.slice(1).split(';').map(p => p.trim());
    else if (line.trim()) out.at(-1).structures.push(line.trim());
  }
  for (const p of out) {
    const wrong = [...p.structures.filter(n => !names.has(n)), ...p.animations.filter(a => !animations.has(a))];
    if (wrong.length) throw new Error(`parcours_fr.txt, ${p.id} : inconnus : ${wrong.join(' ; ')}`);
  }
  return out;
}

// Applique content/lexique/corrections_source.json aux noms du corps et des organes.
export async function correct(meta, catalog, female) {
  const rules = JSON.parse(await readFile(path.join(PATHS.lexique, 'corrections_source.json'), 'utf8'));
  const sets = Object.fromEntries(catalog.organs.map(o => [o.id, o.parts]));
  sets.corps = meta.parts;
  sets.corps_femme = female.parts;
  const opposite = { left: 'right', right: 'left', L: 'R', R: 'L' };
  for (const rule of rules.inverser_cotes) {
    const [key, field] = rule.noms ? ['noms', 'en'] : ['ids', 'id'];
    const pattern = new RegExp(rule[key]);
    const matched = new Map(sets[rule.organe].filter(p => pattern.test(p[field])).map(p => [p[field], p]));
    assert.ok(matched.size, `correction sans objet : ${rule[key]}`);
    const names = new Map([...matched].map(([k, p]) => [k, [p.fr, p.en]]));
    for (const [k, p] of matched) {
      const twin = k.replace(/(?<![a-zA-Z])(left|right|L|R)(?![a-zA-Z])/g, side => opposite[side]);
      assert.ok(twin !== k && names.has(twin), `pas de symetrique pour ${k}`);
      [p.fr, p.en] = names.get(twin);
    }
  }
  for (const rule of rules.noms_a_verifier) {
    const pattern = new RegExp(rule.ids);
    const matched = sets[rule.organe].filter(p => pattern.test(p.id));
    assert.ok(matched.length, `correction sans objet : ${rule.ids}`);
    for (const p of matched) {
      const right = /(^right |\(right\))/.test(p.en);
      p.origin = p.en.replace(/^(left|right) | \([^(]*$/g, '');
      p.fr = `aire corticale à vérifier ${rule.repere} (${right ? 'côté droit' : 'côté gauche'})`;
      p.en = `unverified cortical area ${rule.repere} (${right ? 'right' : 'left'})`;
      p.unverified = true;
    }
  }
}
