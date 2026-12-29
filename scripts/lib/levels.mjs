// Textes par niveau scolaire (content/niveaux) : fiches, animations et parcours. Rattaches aux memes structures que l'universite.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PATHS } from './paths.mjs';
import { baseName } from '../../web/src/core/text.js';

export const LEVELS = ['primaire', 'college'];
const read = async name => (await readFile(path.join(PATHS.lexique, '..', 'niveaux', name), 'utf8')).split(/\r?\n/).filter(l => l.trim() && !l.startsWith(';'));
const split = (text, by) => text.split(by).map(s => s.trim());

async function fiches(level) {
  const cards = [];
  for (const line of await read(`${level}.txt`)) {
    if (line.startsWith('@')) {
      const at = line.indexOf('|'), keys = split(line.slice(at + 1), /\s;\s/);
      cards.push({ title: line.slice(1, at).trim(), names: keys.filter(k => !k.startsWith('~')), rules: keys.filter(k => k.startsWith('~')).map(k => new RegExp(k.slice(1))) });
      continue;
    }
    const card = cards.at(-1), text = line.slice(2).trim();
    if (line.startsWith('D ')) card.what = text;
    else if (line.startsWith('R ')) card.role = text;
    else if (line.startsWith('S ')) card.fact = text;
    else if (line.startsWith('Q ')) { const [question, right, ...wrong] = split(text, '|'); assert.equal(wrong.length, 2, line); card.quiz = { question, right, wrong }; }
    else assert.fail(`niveau ${level}, ligne illisible : ${line}`);
  }
  for (const c of cards) assert.ok(c.what && c.role, `niveau ${level}, fiche incomplete : ${c.title}`);
  return cards;
}

async function animations(level, physiology) {
  const out = [];
  for (const line of await read(`anim_${level}.txt`)) {
    if (line.startsWith('@')) { const [id, title] = split(line.slice(1), '|'); out.push({ id, title, phases: [] }); continue; }
    const now = out.at(-1);
    if (line.startsWith('*')) { const [title, text] = split(line.slice(1), '|'); (now.facts ||= []).push({ title, text }); }
    else if (line.startsWith('?')) { const [question, right, a, b, at, why] = split(line.slice(1), '|'); assert.ok(why && Number.isFinite(Number(at)), line); (now.quiz ||= []).push({ question, right, wrong: [a, b], at: Number(at), why }); }
    else { const [title, text] = split(line, '|'); assert.ok(text, line); now.phases.push({ title, text }); }
  }
  for (const a of out) {
    const source = physiology.find(p => p.id === a.id);
    assert.ok(source, `animation inconnue : ${a.id}`);
    assert.equal(a.phases.length, source.phases.length, `niveau ${level}, ${a.id} : nombre d'etapes`);
    if (source.quiz) assert.ok(a.quiz && a.facts, `niveau ${level}, ${a.id} : cas sans questions`);
  }
  return out;
}

async function parcours(level, names, animations) {
  const out = [];
  for (const line of await read(`parcours_${level}.txt`)) {
    if (line.startsWith('@')) { const [id, title] = split(line.slice(1), '|'); out.push({ id: `${level}-${id}`, title, goal: '', animations: [], structures: [] }); }
    else if (line.startsWith('=')) out.at(-1).goal = line.slice(1).trim();
    else if (line.startsWith('*')) out.at(-1).animations = split(line.slice(1), ';');
    else out.at(-1).structures = split(line, ';');
  }
  for (const p of out) for (const n of p.structures) assert.ok(names.has(n), `parcours ${p.id} : ${n} inconnu`);
  for (const p of out) for (const a of p.animations) assert.ok(animations.some(x => x.id === a), `parcours ${p.id} : animation ${a} absente du niveau`);
  return out;
}

// Mondes et jeux du primaire, enquetes et schemas du college.
async function activities(level, names, anims) {
  const known = n => assert.ok(names.has(n) || names.has(`right ${n}`), `activites ${level} : ${n} inconnu`), animation = id => assert.ok(anims.some(a => a.id === id), `activites ${level} : animation ${id} absente`);
  if (level === 'primaire') {
    const out = { worlds: [], puzzle: [], orders: [], facts: [] };
    for (const line of await read('jeux_primaire.txt')) {
      const kind = line[0], f = split(line.slice(2), '|');
      if (kind === 'T') { const animations = split(f[3], ';'); animations.forEach(animation); out.worlds.push({ id: f[0], title: f[1], hello: f[2], animations }); }
      else if (kind === 'P') { known(f[0]); out.puzzle.push({ en: f[0], name: f[1], hint: f[2] }); }
      else if (kind === 'O') { animation(f[2]); out.orders.push({ title: f[0], ask: f[1], animation: f[2], steps: split(f[3], ';') }); }
      else if (kind === 'V' || kind === 'F') { assert.equal(f.length, 2, line); out.facts.push({ text: f[0], right: kind === 'V', why: f[1] }); }
      else assert.fail(`jeux illisibles : ${line}`);
    }
    return out;
  }
  const out = { inquiries: [], schemas: [] };
  for (const line of await read('enquetes_college.txt')) {
    const now = out.inquiries.at(-1), body = line.slice(2).trim(), f = split(body, '|');
    if (line[0] === '@') { const [id, title] = split(line.slice(1), '|'); out.inquiries.push({ id, title, ideas: [], clues: [] }); }
    else if (line[0] === 'C') now.story = body;
    else if (line[0] === 'H') now.ideas.push({ text: body.replace(/^\*\s*/, ''), right: body.startsWith('*') });
    else if (line[0] === 'I') {
      const [title, action, text, question, right, ...wrong] = f, [kind, what = ''] = split(action, ':');
      assert.equal(wrong.length, 2, line);
      assert.ok(['labo', 'anim', 'voir', 'coupe'].includes(kind), line);
      if (kind === 'anim') animation(what); else if (what) split(what, ';').forEach(known);
      now.clues.push({ title, kind, what: kind === 'anim' ? what : split(what, ';').filter(Boolean), text, question, right, wrong });
    } else if (line[0] === 'B') now.end = body.split(/(\[[^\]]+\])/).filter(Boolean).map(t => (t[0] === '[' ? t.slice(1, -1).split('/') : t));
    else if (line[0] === 'S') { const list = split(f[3], ';'); list.forEach(known); out.schemas.push({ id: f[0], title: f[1], show: f[2], names: list }); }
    else assert.fail(`enquetes illisibles : ${line}`);
  }
  for (const q of out.inquiries) { assert.equal(q.ideas.filter(i => i.right).length, 1, q.id); assert.ok(q.story && q.end && q.clues.length >= 3, q.id); }
  return out;
}

const own = (cards, en) => {
  const base = baseName(en), exact = cards.findIndex(c => c.names.includes(base));
  return exact >= 0 ? exact : cards.findIndex(c => c.rules.some(r => r.test(base)));
};
// Fiche de chaque structure : la sienne, sinon celle du plus petit ensemble qui la contient.
function indexOf(cards, meta) {
  const index = {}, groups = meta.groups.map(g => [new Set(g.els), own(cards, g.en)]).filter(([, at]) => at >= 0).sort((a, b) => a[0].size - b[0].size);
  for (const s of [...meta.groups, ...meta.parts.map((p, i) => ({ en: p.en, els: [i] }))]) {
    let at = own(cards, s.en);
    if (at < 0) at = groups.find(([set]) => s.els.every(i => set.has(i)))?.[1] ?? -1;
    if (at >= 0) index[s.en] = at;
  }
  return index;
}

// Laboratoires et schemas du lycee : il garde les fiches completes, ses activites s'y ajoutent.
async function bench(names) {
  const out = { labs: [], schemas: [] };
  for (const line of await read('labos_lycee.txt')) {
    const kind = line[0], f = split(line.slice(2), '|'), now = out.labs.at(-1);
    if (kind === 'L') out.labs.push({ id: f[0], title: f[1], theme: f[2], intro: f[3], questions: [], keep: [] });
    else if (kind === 'Q') { const [question, right, a, b, why] = f; assert.ok(why, line); now.questions.push({ question, right, wrong: [a, b], why }); }
    else if (kind === 'K') now.keep.push(f[0]);
    else if (kind === 'S') { const list = split(f[3], ';'); for (const n of list) assert.ok(names.has(n) || names.has(`right ${n}`), `lycee : ${n} inconnu`); out.schemas.push({ id: f[0], title: f[1], show: f[2], names: list }); }
    else assert.fail(`labos illisibles : ${line}`);
  }
  return out;
}

export async function levels(meta, female, catalog) {
  const names = new Set([...meta.parts, ...meta.groups].map(s => s.en)), bases = new Set([...[meta, female].flatMap(m => [...m.parts, ...m.groups])].map(s => baseName(s.en)));
  const lycee = { play: await bench(names) };
  for (const body of [meta, female]) body.levels = { lycee };
  for (const level of LEVELS) {
    const cards = await fiches(level), anims = await animations(level, meta.physiology), paths = await parcours(level, names, anims), play = await activities(level, names, anims);
    const lost = cards.flatMap(c => c.names.filter(n => !bases.has(n)));
    assert.ok(!lost.length, `niveau ${level} : noms sans structure : ${lost.join(' ; ')}`);
    const organs = Object.fromEntries(catalog.organs.flatMap(o => o.parts).map(p => [p.en, own(cards, p.en)]).filter(([, at]) => at >= 0));
    const shown = cards.map(({ rules, ...card }) => card);
    for (const body of [meta, female]) body.levels[level] = { cards: shown, index: indexOf(cards, body), organs, animations: anims, paths: body === meta ? paths : [], play };
  }
}
