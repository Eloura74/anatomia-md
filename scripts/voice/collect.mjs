// Liste des textes que l'application peut lire a voix haute, a partir du site construit (public/data).
// usage : node scripts/voice/collect.mjs liste.json
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PATHS } from '../lib/paths.mjs';
import { nameParts, spoken, voiceKey } from '../../shared/voice-key.mjs';

const json = async name => JSON.parse(await readFile(path.join(PATHS.public, 'data', name), 'utf8'));
const out = new Map();
function add(group, ...texts) {
  for (const raw of texts.flat()) {
    const text = spoken(raw);
    if (!text) continue;
    const key = voiceKey(text), known = out.get(key);
    if (known && known.text !== text) throw new Error(`Deux textes ont la meme empreinte : ${known.text} / ${text}`);
    if (!known) out.set(key, { key, group, text });
  }
}
const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

const [male, female, organs] = await Promise.all(['atlas.json', 'atlas_f.json', 'organs.json'].map(json));
// Les textes guides d'abord : ce sont eux que le depot garde (assets/voice).
add('guide', male.tours.flatMap(t => t.steps.map(s => s.text)), male.physiology.flatMap(p => p.phases.map(s => s.text)), male.comparison.phases.map(s => s.text));
add('guide', male.physiology.flatMap(p => (p.facts || []).flatMap(f => (f.title === 'À retenir' ? f.text.split(' ; ').map(cap) : [f.text]))));
add('guide', male.tutorial.flatMap(c => c.steps.map(s => s.text)));
add('guide', Object.values(male.cards).flatMap(card => card.split('\n').filter(l => l.startsWith('•')).map(l => l.slice(1))));
// Les parcours : noms et textes de leurs structures (memes choix que essentials(), features/learn/panel.js).
const bare = en => en.replace(/\b(left|right)\b\s*/g, '').trim();
for (const en of male.paths.flatMap(p => p.structures)) {
  add('guide', nameParts(cap([...male.groups, ...male.parts].find(p => p.en === en).fr)));
  const muscle = male.muscles.list[male.muscles.index[bare(en)]], card = male.anatomy.list[male.anatomy.index[bare(en)]];
  if (muscle) add('guide', muscle.origin, muscle.insertion, muscle.action);
  else if (card) add('guide', card.what.join(' '), card.role || []);
}
add('muscles', 'Origine', 'Terminaison', 'Innervation', 'Action', 'À noter');
add('muscles', male.muscles.list.flatMap(m => [m.origin, m.insertion, m.nerve, m.action, m.note]));
add('fiches', 'Situation', 'Rôle', 'À repérer', 'En clinique');
add('fiches', male.anatomy.list.flatMap(c => [c.what.join(' '), c.where || [], c.role || [], c.marks || [], c.clinic || []].flat()));
for (const set of [male.parts, male.groups, female.parts, female.groups, ...organs.organs.map(o => o.parts)]) add('noms', set.flatMap(p => (p.fr ? nameParts(cap(p.fr)) : [])));
add('noms', organs.organs.map(o => o.fr));

// Niveaux scolaires (scripts/lib/levels.mjs).
for (const { cards, animations, play } of Object.values(male.levels)) {
  // Jeux du primaire et enquetes du college.
  add('niveaux', (play.worlds || []).map(w => w.hello), (play.puzzle || []).map(p => p.hint), (play.orders || []).map(o => o.ask), (play.facts || []).flatMap(f => [f.text, f.why]));
  add('niveaux', (play.inquiries || []).flatMap(q => [q.title, q.story, ...q.clues.map(c => c.text)]));
  if (!cards) continue; // le lycee lit les fiches completes
  add('niveaux', 'À quoi ça sert ?', 'Le sais-tu ?', cards.flatMap(c => [...nameParts(cap(c.title)), c.what, c.role, c.fact].filter(Boolean)));
  add('niveaux', animations.flatMap(a => [...a.phases.map(p => p.text), ...(a.facts || []).flatMap(f => [f.title, f.text])]));
}

const list = [...out.values()];
await writeFile(process.argv[2] || 'textes-voix.json', JSON.stringify(list, null, 1));
const count = list.reduce((sum, item) => ({ ...sum, [item.group]: (sum[item.group] || 0) + 1 }), {});
console.log(list.length, 'textes', JSON.stringify(count));
