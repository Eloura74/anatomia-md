// Classe en direct : la seance cote serveur, les questions et le serveur HTTP.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, newCode } from '../../server/classe.mjs';
import { identifyChoices, neighbours, percentages } from '../../web/src/features/classe/quiz.js';
import { createClassServer, addresses } from '../../scripts/classe-server.mjs';

const question = { text: 'Quel muscle ?', choices: ['Soléaire', 'Plantaire', 'Poplité'], correct: 1, hideNames: true };

test('la bonne reponse reste cachee aux eleves jusqu a la correction', () => {
  const room = createRoom('AAAAAA');
  const teacher = [], student = [];
  room.join('teacher', '', s => teacher.push(s));
  room.join('student', 'eleve0001', s => student.push(s));
  assert.equal(teacher.at(-1).students, 1);
  assert.equal(room.teach({ question }), true);
  assert.equal(teacher.at(-1).question.correct, 1);
  assert.equal('correct' in student.at(-1).question, false);
  assert.equal(student.at(-1).counts, undefined);
  const id = student.at(-1).question.id;
  assert.equal(room.answer({ id: 'eleve0001', question: id, choice: 0 }), true);
  assert.equal(room.answer({ id: 'eleve0001', question: id, choice: 1 }), true); // changement d'avis
  assert.deepEqual(teacher.at(-1).counts, [0, 1, 0]);
  room.teach({ reveal: true });
  assert.equal(student.at(-1).question.correct, 1);
  assert.deepEqual(student.at(-1).counts, [0, 1, 0]);
  assert.equal(room.answer({ id: 'eleve0001', question: id, choice: 2 }), false);
});

test('les envois mal formes sont refuses', () => {
  const room = createRoom();
  assert.equal(room.teach(null), false);
  assert.equal(room.teach({ screen: { view: '<script>' } }), false);
  assert.equal(room.teach({ screen: { view: 'm=c&s=' + 'a'.repeat(9000) } }), false);
  assert.equal(room.teach({ question: { text: 'x', choices: ['une seule'] } }), false);
  assert.equal(room.teach({ screen: { view: 'm=c&l=20000000&cam=1%2C2', render: 'bizarre', physio: '../x', lens: ['a', 1] } }), true);
  assert.deepEqual(room.view('student').screen, { view: 'm=c&l=20000000&cam=1%2C2', render: 'classic', physio: '', lens: null });
  room.teach({ question });
  const asked = room.view('student').question.id;
  assert.equal(room.answer({ id: 'x', question: asked, choice: 0 }), false);
  assert.equal(room.answer({ id: 'eleve0001', question: asked, choice: 3 }), false);
  assert.equal(room.answer({ id: 'eleve0001', question: asked + 1, choice: 0 }), false);
  assert.match(newCode(), /^[A-HJKMNP-Z2-9]{6}$/);
});

test('une question de reconnaissance a des reponses distinctes et la bonne', () => {
  let n = 0;
  const random = () => [0.1, 0.9, 0.4, 0.7][n++ % 4];
  const quiz = identifyChoices('Soléaire', ['soléaire', 'Plantaire', 'Poplité', 'Plantaire', 'Jumeau', 'Tibial'], s => s.toLowerCase(), random);
  assert.equal(quiz.choices.length, 4);
  assert.equal(new Set(quiz.choices).size, 4);
  assert.equal(quiz.choices[quiz.correct], 'Soléaire');
  assert.equal(identifyChoices('A', ['A']), null);
  assert.deepEqual(percentages([1, 3]), [25, 75]);
  assert.deepEqual(percentages([0, 0]), [0, 0]);
});

test('les adresses reseau : le Wi-Fi avant les cartes virtuelles', () => {
  const list = addresses({
    'vEthernet (WSL)': [{ family: 'IPv4', internal: false, address: '172.20.0.1' }],
    'Wi-Fi': [{ family: 'IPv6', internal: false, address: 'fe80::1' }, { family: 'IPv4', internal: false, address: '192.168.1.12' }],
    lo: [{ family: 'IPv4', internal: true, address: '127.0.0.1' }],
  });
  assert.deepEqual(list, ['192.168.1.12', '172.20.0.1']);
});

test('le serveur exige la cle du professeur et le code de la classe', async () => {
  const { server, room, token } = createClassServer({ room: createRoom('BBBBBB'), token: 'cle-d-essai' });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const base = `http://127.0.0.1:${server.address().port}/classe/`;
  const post = (path, body, headers) => fetch(base + path, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
  try {
    assert.equal((await post('prof', { question })).status, 403);
    assert.equal((await post('prof', { question }, { 'x-prof': 'cle-d-essaX' })).status, 403);
    assert.equal((await post('prof', { question }, { 'x-prof': token })).status, 200);
    assert.equal((await post('prof', 'pas du json', { 'x-prof': token })).status, 400);
    assert.equal((await post('rep', { code: 'ZZZZZZ', id: 'eleve0001', question: 1, choice: 0 })).status, 403);
    assert.equal((await post('rep', { code: room.code, id: 'eleve0001', question: 1, choice: 0 })).status, 200);
    assert.equal((await post('rep', 'x'.repeat(2000))).status, 403);
    assert.equal((await fetch(base + 'events?code=ZZZZZZ')).status, 403);
    // Une adresse illisible ne doit pas arreter le serveur.
    assert.notEqual((await fetch(base.replace('classe/', '%E0%A4%A'))).status, 200);
    const info = await (await fetch(base + 'info')).json();
    assert.deepEqual(info, { service: 'anatomia-classe' });
    assert.equal((await (await fetch(base + 'info', { headers: { 'x-prof': token } })).json()).code, 'BBBBBB');
  } finally { server.closeAllConnections(); server.close(); }
});

test('les pieges sont voisins et nommes de la meme facon', () => {
  const near = neighbours('Soléaire', [
    { name: 'Petit pectoral gauche', distance: 0.01 }, { name: 'Plantaire', distance: 0.03 }, { name: 'Soléaire', distance: 0 },
    { name: 'Poplité', distance: 0.02 }, { name: 'Masséter', distance: 1.4 }, { name: 'Tibial postérieur', distance: 0.05 },
  ], s => s.toLowerCase(), 3);
  assert.deepEqual(near, ['Poplité', 'Plantaire', 'Tibial postérieur']);
});

test('examen : lancement, copies, ecran du professeur coupe, publication', () => {
  const room = createRoom('ABCDEF');
  const seen = { teacher: null, student: null };
  room.join('teacher', 'prof', s => { seen.teacher = s; });
  room.join('student', 'abcdefgh1234', s => { seen.student = s; });
  room.teach({ screen: { view: 'm=c', render: 'classic' } });
  assert.equal(room.teach({ exam: { start: { questions: [] } } }), false);
  assert.equal(room.teach({ exam: { start: { title: 'T', questions: [{ type: 'qcm', prompt: 'x', choices: ['a', 'b'], correct: 1 }] } } }), true);
  assert.equal(seen.student.screen, null);
  assert.equal(seen.student.exam.title, 'T');
  assert.equal(room.teach({ question: { text: 'y', choices: ['a', 'b'] } }), false);
  assert.equal(room.sit({ id: 'abcdefgh1234', join: 'Ana' }), true);
  assert.equal(room.sit({ id: 'abcdefgh1234', q: 0, answer: { choice: 1 } }), true);
  assert.equal(seen.teacher.exam.students[0].note, 20);
  assert.equal(JSON.stringify(seen.student).includes('"correct"'), false);
  room.teach({ exam: { release: true } });
  assert.equal(seen.student.exam.result.note, 20);
  room.teach({ exam: { stop: true } });
  assert.equal(seen.student.exam, null);
});
