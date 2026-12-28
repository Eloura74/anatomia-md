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

export async function levels(meta, female, catalog) {
  const names = new Set([...meta.parts, ...meta.groups].map(s => s.en)), bases = new Set([...[meta, female].flatMap(m => [...m.parts, ...m.groups])].map(s => baseName(s.en)));
  for (const body of [meta, female]) body.levels = {};
  for (const level of LEVELS) {
    const cards = await fiches(level), anims = await animations(level, meta.physiology), paths = await parcours(level, names, anims);
    const lost = cards.flatMap(c => c.names.filter(n => !bases.has(n)));
    assert.ok(!lost.length, `niveau ${level} : noms sans structure : ${lost.join(' ; ')}`);
    const organs = Object.fromEntries(catalog.organs.flatMap(o => o.parts).map(p => [p.en, own(cards, p.en)]).filter(([, at]) => at >= 0));
    const shown = cards.map(({ rules, ...card }) => card);
    for (const body of [meta, female]) body.levels[level] = { cards: shown, index: indexOf(cards, body), organs, animations: anims, paths: body === meta ? paths : [] };
  }
}
