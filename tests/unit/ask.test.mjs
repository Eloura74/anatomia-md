import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { movesIn, musclesMoving, near, parse, vocabulary } from '../../web/src/features/ask/parse.js';
import { compose, streak } from '../../web/src/features/learn/seance-rules.js';
import { pack, restore, undo, unpack } from '../../web/src/core/backup.js';
import { levelFor } from '../../web/src/engine/lod.js';
import { closed } from '../../scripts/lib/lod.mjs';

const nerves = ['Nerf médian', 'Nerf ulnaire', 'Nerf fibulaire profond'];
const vocab = vocabulary([
  ['right deltoid', 'muscle deltoïde droit'], ['right patella', 'patella droite'], ['right scapula', 'scapula droite'], ['liver', 'foie'], ['pancreas', 'pancréas'],
  ['biceps femoris', 'biceps fémoral'], ['biceps brachii', 'biceps brachial'], ['right flexor pollicis longus', 'muscle long fléchisseur du pouce droit'], ['right vastus medialis', 'muscle vaste médial droit'], ['thyroid cartilage', 'cartilage thyroïde'], ['abdomen', 'abdomen'], ['right rectus abdominis', 'droit de l’abdomen droit'], ['right supinator', 'muscle supinateur droit'], ['right liver lobe', 'lobe droit du foie'],
].map(([key, text]) => ({ key, text })), nerves);
const ask = q => parse(q, vocab, nerves);

test('question : la rubrique et la structure', () => {
  for (const [q, intent, key] of [
    ['Quel nerf commande le deltoïde ?', 'nerves', 'right deltoid'], ['à quoi sert le foie', 'role', 'liver'], ['Qu’y a-t-il autour de la rotule ?', 'near', 'right patella'],
    ['quels muscles s’attachent sur l’omoplate', 'attach', 'right scapula'], ['ou est le pancréa', 'where', 'pancreas'], ['origine du droit de l’abdomen', 'origin', 'right rectus abdominis'], ['nerf du muscle supinateur', 'nerves', 'right supinator'], ['rôle du long fléchisseur du pouce', 'role', 'right flexor pollicis longus'],
  ]) { const found = ask(q); assert.equal(found.intent, intent, q); assert.equal(found.key, key, q); }
});
test('question : le nerf nommé prime, même proche d’un autre mot', () => {
  assert.deepEqual(ask('Quels muscles innerve le nerf médian ?'), { intent: 'nerve', nerve: 'Nerf médian', side: 'right' });
  assert.equal(ask('muscles du nerf cubital gauche').nerve, 'Nerf ulnaire');
  assert.equal(ask('muscles du nerf cubital gauche').side, 'left');
});
test('question : mot ambigu, sens courant d’abord et les autres proposés', () => {
  const found = ask('origine du biceps');
  assert.equal(found.key, 'biceps brachii');
  assert.ok(found.others.includes('biceps femoris'));
  assert.equal(ask('la thyroïde').absent, 'glande thyroide');
});
test('question : santé et hors sujet ne reçoivent pas de réponse inventée', () => {
  assert.equal(ask("j'ai mal au foie").intent, 'symptom');
  assert.equal(ask('recette de crêpes').intent, 'unknown');
  assert.equal(ask('').intent, 'unknown');
});
test('mouvement : verbe, segment, complément partagé, participe ignoré', () => {
  assert.deepEqual(movesIn('Fléchit et incline ulnairement le poignet.'), [['flexion', ['poignet']], ['inclinaison', ['poignet']]]);
  assert.deepEqual(movesIn('Rotation latérale de la cuisse ; abduction quand la hanche est fléchie.'), [['rotation latérale', ['hanche']], ['abduction', ['hanche']]]);
  assert.deepEqual([ask('qui fléchit le coude ?').move, ask('qui fléchit le coude ?').place], ['flexion', 'coude']);
});
test('mouvement : les fléchisseurs du coude des fiches réelles', () => {
  const { list } = JSON.parse(readFileSync(new URL('../../public/data/atlas.json', import.meta.url))).muscles;
  const names = musclesMoving(list, 'flexion', 'coude').map(m => m.name);
  for (const n of ['brachialis', 'brachioradialis']) assert.ok(names.includes(n), n);
  assert.ok(!names.some(n => /triceps|anconeus/.test(n)));
  assert.ok(musclesMoving(list, 'flexion', 'doigts').every(m => !/hallucis|foot/.test(m.name)));
});
test('une lettre d’écart au plus', () => {
  assert.ok(near('pancrea', 'pancreas') && near('femur', 'femur') && near('scapila', 'scapula'));
  assert.ok(!near('foie', 'fibula') && !near('radius', 'radial'));
});
test('séance : dû, erreurs, puis nouveautés de plusieurs systèmes, sans doublon', () => {
  const c = (en, layer) => ({ en, layer }), late = Array.from({ length: 8 }, (_, i) => c(`l${i}`, 1)), wrong = [late[0], ...Array.from({ length: 5 }, (_, i) => c(`w${i}`, 2))];
  const fresh = Array.from({ length: 30 }, (_, i) => c(`f${i}`, i % 3 + 1)), list = compose({ late, wrong, fresh, seed: 7 });
  assert.equal(list.length, 10);
  assert.equal(new Set(list).size, 10);
  assert.equal(list.filter(x => x.en[0] === 'l').length, 5);
  assert.equal(list.filter(x => x.en[0] === 'w').length, 3);
  assert.deepEqual(compose({ late, wrong, fresh, seed: 7 }), list);
  assert.equal(compose({ late: late.slice(0, 2), wrong: [], fresh: [], seed: 1 }).length, 2);
});
test('série de jours : aujourd’hui non fait ne casse rien, un trou si', () => {
  const now = new Date(2026, 11, 28, 9), done = { right: 1, total: 1 };
  assert.equal(streak({ '2026-12-27': done, '2026-12-26': done }, now), 2);
  assert.equal(streak({ '2026-12-28': done, '2026-12-26': done }, now), 1);
  assert.equal(streak({}, now), 0);
});

const memory = start => { const map = new Map(Object.entries(start)); return { get length() { return map.size; }, key: i => [...map.keys()][i], getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k) }; };
test('sauvegarde : aller, retour, session et qualité laissées sur l’appareil', () => {
  const pc = memory({ 'anatomia.notes': '{"a":1}', 'anatomia.corps': 'femme', 'anatomia.session': '"secret"', 'anatomia.prefs': '{"ui":"clair","quality":"ultra"}', autre: 'x' });
  const text = pack(pc, 'v'), { data } = unpack(text);
  assert.ok(!text.includes('secret') && !text.includes('ultra'));
  const phone = memory({ 'anatomia.notes': '{"b":2}', 'anatomia.session': '"moi"', 'anatomia.prefs': '{"quality":"eco"}', autre: 'y' });
  restore(phone, data);
  assert.equal(phone.getItem('anatomia.notes'), '{"a":1}');
  assert.equal(phone.getItem('anatomia.corps'), 'femme');
  assert.equal(phone.getItem('anatomia.session'), '"moi"');
  assert.deepEqual(JSON.parse(phone.getItem('anatomia.prefs')), { ui: 'clair', quality: 'eco' });
  assert.equal(phone.getItem('autre'), 'y');
  assert.ok(undo(phone));
  assert.equal(phone.getItem('anatomia.notes'), '{"b":2}');
  assert.equal(phone.getItem('anatomia.corps'), null);
});
test('sauvegarde : fichiers étrangers refusés', () => {
  for (const bad of ['{}', '[]', 'null', 'x', '{"format":"anatomia-sauvegarde","version":2,"data":{"anatomia.notes":{}}}', '{"format":"anatomia-sauvegarde","version":1,"data":{"autre":1}}']) assert.throws(() => unpack(bad));
});
test('maillages allégés : le niveau suit la taille du pixel ; surface fermée ou non', () => {
  assert.equal(levelFor(0.0001, [1, 1, 1]), -1);
  assert.equal(levelFor(1, [1, 1, 1]), 2);
  assert.equal(levelFor(1, [1, 0, 0]), 0);
  const p = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]), t = [0, 2, 1, 0, 1, 3, 1, 2, 3, 0, 3, 2];
  assert.equal(closed(p, t), true);
  assert.equal(closed(p, t.slice(3)), false);
});
