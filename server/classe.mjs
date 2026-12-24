// Classe en direct : l'etat d'une seance, tenu en memoire et nulle part ailleurs.
// Aucun nom, aucune adresse, aucun resultat conserve : tout disparait a la fermeture du serveur.
import { randomBytes } from 'node:crypto';

const LIMITS = { view: 8000, question: 200, choice: 80, students: 500 };
const RENDERS = ['classic', 'holo', 'xray'];
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sans les caracteres qui se confondent

export const newCode = () => [...randomBytes(6)].map(b => ALPHABET[b % ALPHABET.length]).join('');

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export function createRoom(code = newCode()) {
  let screen = null, question = null, revealed = false, serial = 0, ended = false;
  const answers = new Map();   // identifiant tire au hasard par l'appareil -> choix
  const listeners = new Set(); // { role, id, send }

  const counts = () => {
    const out = question ? question.choices.map(() => 0) : [];
    for (const choice of answers.values()) out[choice]++;
    return out;
  };
  // Plusieurs onglets ou une reconnexion d'un meme appareil ne comptent qu'une fois.
  const students = () => new Set([...listeners].filter(l => l.role === 'student').map(l => l.id)).size;

  function view(role) {
    const teacher = role === 'teacher';
    return {
      screen, revealed, ended,
      question: question && {
        id: question.id, text: question.text, choices: question.choices, hideNames: question.hideNames,
        ...((teacher || revealed) && { correct: question.correct }),
      },
      ...((teacher || revealed) && { counts: counts() }),
      ...(teacher && { students: students(), answered: answers.size }),
    };
  }

  const publish = role => {
    for (const l of listeners) if (!role || l.role === role) l.send(view(l.role));
  };

  // Ordre du professeur. Retourne false s'il est mal forme.
  function teach(message) {
    if (!message || typeof message !== 'object') return false;
    if (message.screen !== undefined) {
      const { view: hash, render, physio } = message.screen || {};
      if (typeof hash !== 'string' || hash.length > LIMITS.view || !/^[\w%&=.,+*|-]*$/.test(hash)) return false;
      screen = {
        view: hash, render: RENDERS.includes(render) ? render : 'classic',
        physio: /^[a-z]+\/\d{1,2}$/.test(physio || '') ? physio : '',
        lens: Array.isArray(message.screen.lens) && message.screen.lens.length === 2 && message.screen.lens.every(Number.isFinite) ? message.screen.lens : null,
      };
    } else if (message.question !== undefined) {
      const q = message.question;
      if (q === null) question = null;
      else {
        const choices = Array.isArray(q.choices) ? q.choices.map(c => text(c, LIMITS.choice)).filter(Boolean).slice(0, 6) : [];
        const title = text(q.text, LIMITS.question);
        if (!title || choices.length < 2) return false;
        const correct = Number.isInteger(q.correct) && q.correct >= 0 && q.correct < choices.length ? q.correct : null;
        question = { id: ++serial, text: title, choices, correct, hideNames: q.hideNames === true };
      }
      answers.clear();
      revealed = false;
    } else if (message.reveal === true && question) {
      revealed = true;
    } else if (message.end === true) {
      ended = true;
      question = null;
      answers.clear();
    } else return false;
    publish();
    return true;
  }

  // Reponse d'un eleve : modifiable tant que la correction n'est pas affichee.
  function answer({ id, question: asked, choice } = {}) {
    if (!/^[a-z0-9]{8,40}$/.test(id || '') || !question || revealed || asked !== question.id) return false;
    if (!Number.isInteger(choice) || choice < 0 || choice >= question.choices.length) return false;
    if (!answers.has(id) && answers.size >= LIMITS.students) return false;
    answers.set(id, choice);
    publish('teacher');
    return true;
  }

  // Abonne un ecran ; retourne de quoi le desabonner.
  function join(role, id, send) {
    const listener = { role, id, send };
    listeners.add(listener);
    send(view(role));
    if (role === 'student') publish('teacher');
    return () => {
      listeners.delete(listener);
      if (role === 'student') publish('teacher');
    };
  }

  return { code, teach, answer, join, view, get size() { return students(); } };
}
