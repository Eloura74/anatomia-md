// Classe en direct : l'etat d'une seance, tenu en memoire et nulle part ailleurs.
// Questions en direct : aucun nom, aucune adresse. Examen : le nom que l'eleve saisit et ses reponses,
// pour les notes du professeur. Rien n'est ecrit sur le disque : tout disparait a la fermeture du serveur.
import { randomBytes } from 'node:crypto';
import { createExam } from '../shared/exam.mjs';

const LIMITS = { view: 8000, question: 200, choice: 80, students: 500 };
const RENDERS = ['classic', 'holo', 'xray'];
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sans les caracteres qui se confondent

export const newCode = () => [...randomBytes(6)].map(b => ALPHABET[b % ALPHABET.length]).join('');

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export function createRoom(code = newCode()) {
  let screen = null, question = null, revealed = false, serial = 0, ended = false;
  let exam = null, timeUp = null;
  const answers = new Map();   // identifiant tire au hasard par l'appareil -> choix
  const listeners = new Set(); // { role, id, send }

  const counts = () => {
    const out = question ? question.choices.map(() => 0) : [];
    for (const choice of answers.values()) out[choice]++;
    return out;
  };
  // Plusieurs onglets ou une reconnexion d'un meme appareil ne comptent qu'une fois.
  const students = () => new Set([...listeners].filter(l => l.role === 'student').map(l => l.id)).size;

  function view(role, id) {
    const teacher = role === 'teacher';
    // Pendant un examen, l'ecran du professeur n'est plus transmis : il montrerait les reponses.
    if (exam) {
      return {
        screen: null, question: null, revealed: false, ended,
        exam: teacher ? exam.teacherView() : exam.studentView(id),
        ...(teacher && { students: students() }),
      };
    }
    return {
      screen, revealed, ended, exam: null,
      question: question && {
        id: question.id, text: question.text, choices: question.choices, hideNames: question.hideNames,
        ...((teacher || revealed) && { correct: question.correct }),
      },
      ...((teacher || revealed) && { counts: counts() }),
      ...(teacher && { students: students(), answered: answers.size }),
    };
  }

  const publish = (role, id) => {
    for (const l of listeners) if ((!role || l.role === role) && (!id || l.id === id)) l.send(view(l.role, l.id));
  };

  function stopExam() {
    clearTimeout(timeUp);
    exam = null;
  }

  // Ordres du professeur sur l'examen : lancer, clore, publier, corriger a la main, retirer.
  function examine(order) {
    if (!order || typeof order !== 'object') return false;
    if (order.start !== undefined) {
      const next = createExam(order.start);
      if (!next) return false;
      stopExam();
      exam = next;
      question = null;
      answers.clear();
      if (exam.deadline) {
        timeUp = setTimeout(publish, exam.deadline - Date.now() + 3500);
        timeUp.unref?.();
      }
      return true;
    }
    if (!exam) return false;
    if (order.close === true) exam.close();
    else if (order.release === true) exam.release();
    else if (order.stop === true) stopExam();
    else if (order.override) return exam.override(order.override.id, order.override.q, order.override.value);
    else return false;
    return true;
  }

  // Copie d'un eleve pendant l'examen.
  function sit(message) {
    const { id } = message || {};
    if (!exam || typeof id !== 'string') return false;
    const done = message.join !== undefined ? exam.join(id, message.join)
      : message.submit === true ? exam.submit(id)
        : message.away === true ? exam.away(id)
          : exam.answer(id, message.q, message.answer);
    if (!done) return false;
    publish('teacher');
    publish('student', id);
    return true;
  }

  // Ordre du professeur. Retourne false s'il est mal forme.
  function teach(message) {
    if (!message || typeof message !== 'object') return false;
    if (message.exam !== undefined) {
      if (!examine(message.exam)) return false;
      publish(message.exam.override ? 'teacher' : undefined);
      return true;
    }
    if (exam && message.end !== true) return message.screen !== undefined; // pas de question pendant un examen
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
      stopExam();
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
    send(view(role, id));
    if (role === 'student') publish('teacher');
    return () => {
      listeners.delete(listener);
      if (role === 'student') publish('teacher');
    };
  }

  return { code, teach, answer, sit, join, view, get size() { return students(); } };
}
