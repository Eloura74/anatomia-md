// Examen : forme d'un sujet, seance, correction et export des notes.
// Aucune dependance : le serveur de classe et l'application (essai par le professeur) executent le meme code.
export const TYPES = {
  find3d: 'Localiser en 3D',
  name3d: 'Nommer en 3D',
  findslice: 'Localiser sur une coupe',
  nameslice: 'Nommer sur une coupe',
  qcm: 'Question libre',
};
export const LIMITS = { questions: 60, students: 500, title: 120, prompt: 300, choice: 80, name: 60, text: 80, minutes: 240, els: 400 };
const PLANES = ['axial', 'coronal', 'sagittal'];
const VIEW_KEYS = ['m', 'f', 'l', 'x', 'cl', 'cam', 'lens', 'h'];
const GRACE = 3000; // ms : une reponse partie juste avant la fin reste comptee.

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const integer = (value, min, max) => (Number.isInteger(value) && value >= min && value <= max ? value : null);

export const finds = type => type === 'find3d' || type === 'findslice';
export const sliced = type => type === 'findslice' || type === 'nameslice';
export const typed = q => (q.type === 'name3d' || q.type === 'nameslice') && q.mode === 'typed';

function cleanView(view) {
  if (!view || typeof view !== 'object') return null;
  const out = {};
  for (const key of VIEW_KEYS) if (['string', 'number'].includes(typeof view[key])) out[key] = String(view[key]).slice(0, 4000);
  return out.m === 'c' ? out : null;
}

function cleanQuestion(q) {
  if (!q || !Object.hasOwn(TYPES, q.type)) return null;
  const out = { type: q.type, prompt: text(q.prompt, LIMITS.prompt), points: integer(q.points, 1, 10) ?? 1 };
  if (!out.prompt) return null;
  if (q.type !== 'qcm' || q.view) {
    out.view = cleanView(q.view);
    if (!out.view) return null;
  }
  if (q.type !== 'qcm') {
    const els = Array.isArray(q.els) ? [...new Set(q.els.filter(i => integer(i, 0, 100_000) !== null))].slice(0, LIMITS.els) : [];
    if (!els.length) return null;
    out.els = els;
    out.target = text(q.target, LIMITS.choice);
  }
  if (sliced(q.type)) {
    if (!PLANES.includes(q.plane) || !Number.isFinite(q.level)) return null;
    out.plane = q.plane;
    out.level = q.level;
  }
  if (q.type === 'name3d' || q.type === 'nameslice') out.mode = q.mode === 'typed' ? 'typed' : 'choices';
  if (typed(out)) {
    out.accept = (Array.isArray(q.accept) ? q.accept : []).map(a => text(a, LIMITS.choice)).filter(Boolean).slice(0, 8);
    if (!out.accept.length) return null;
  } else if (!finds(q.type)) {
    out.choices = (Array.isArray(q.choices) ? q.choices : []).map(c => text(c, LIMITS.choice)).slice(0, 6);
    if (out.choices.length < 2 || out.choices.some(c => !c)) return null;
    out.correct = integer(q.correct, 0, out.choices.length - 1);
    if (out.correct === null) return null;
  }
  return out;
}

// Un sujet peut venir d'un fichier : seuls les champs attendus sont gardes, avec des tailles bornees.
export function cleanExam(data) {
  if (!data || !Array.isArray(data.questions)) return null;
  const questions = data.questions.slice(0, LIMITS.questions).map(cleanQuestion).filter(Boolean);
  return {
    title: text(data.title, LIMITS.title) || 'Examen',
    minutes: integer(data.minutes, 0, LIMITS.minutes) ?? 0,
    female: data.female === true,
    questions,
  };
}

// ---- Correction
const SIDE = /\b(gauche|droite?)\b/g;
export function fold(value) {
  return String(value).replace(/œ/gi, 'oe').replace(/æ/gi, 'ae').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/^(?:(?:le|la|les|l|un|une|des) )+/, '')
    .replace(/\b(?:muscle|muscles) /g, '');
}
const sideOf = value => (value.match(SIDE) || []).map(s => s.slice(0, 5)).join();
const bare = value => value.replace(SIDE, '').replace(/\s+/g, ' ').trim();

// Reponse tapee : accents, majuscules et articles ignores ; le cote n'est pas exige, un cote faux est une erreur.
export function matches(given, accepted) {
  const answer = fold(given);
  if (!answer) return false;
  return accepted.some(one => {
    const wanted = fold(one);
    if (answer === wanted) return true;
    return bare(answer) === bare(wanted) && (!sideOf(answer) || sideOf(answer) === sideOf(wanted));
  });
}

export function grade(question, answer) {
  if (!answer) return false;
  if (finds(question.type)) return question.els.includes(answer.part);
  if (typed(question)) return matches(answer.text, question.accept);
  return answer.choice === question.correct;
}

export const solution = q => (finds(q.type) ? q.target : typed(q) ? q.accept[0] : q.choices[q.correct]);

export function score(exam, answers, overrides = {}) {
  let points = 0, total = 0;
  const marks = exam.questions.map((q, i) => {
    const right = overrides[i] ?? grade(q, answers[i]);
    total += q.points;
    if (right) points += q.points;
    return right;
  });
  return { marks, points, total, note: total ? Math.round(points / total * 200) / 10 : 0 };
}

// Ce que l'eleve recoit : ni bonne reponse, ni, pour « localiser », les pieces visees.
function publicQuestion(q) {
  const { type, prompt, points, view, plane, level, mode, choices, els } = q;
  return { type, prompt, points, view, plane, level, mode, choices, ...(!finds(type) && { els }) };
}

function cleanAnswer(q, value) {
  if (!value || typeof value !== 'object') return null;
  if (finds(q.type)) return integer(value.part, 0, 100_000) === null ? null : { part: value.part, name: text(value.name, LIMITS.choice) };
  if (typed(q)) return typeof value.text === 'string' ? { text: text(value.text, LIMITS.text) } : null;
  return integer(value.choice, 0, q.choices.length - 1) === null ? null : { choice: value.choice };
}

// ---- Seance : les copies des eleves, tenues en memoire.
export function createExam(definition, { now = Date.now } = {}) {
  const exam = cleanExam(definition);
  if (!exam || !exam.questions.length) return null;
  const copies = new Map(); // identifiant de l'appareil -> copie
  const started = now();
  const deadline = exam.minutes ? started + exam.minutes * 60_000 : 0;
  let closed = false, released = false;

  const open = () => !closed && (!deadline || now() <= deadline + GRACE);
  const left = () => (deadline ? Math.max(0, deadline - now()) : null);
  const writable = id => {
    const copy = copies.get(id);
    return open() && copy && !copy.submitted ? copy : null;
  };

  return {
    exam, deadline,
    join(id, name) {
      const clean = text(name, LIMITS.name);
      if (!/^[a-z0-9]{8,40}$/.test(id || '') || !clean) return false;
      if (copies.has(id)) return true;
      if (!open() || copies.size >= LIMITS.students) return false;
      copies.set(id, { name: clean, answers: {}, overrides: {}, away: 0, joined: now(), submitted: 0 });
      return true;
    },
    answer(id, index, value) {
      const copy = writable(id), question = exam.questions[index];
      if (!copy || !question) return false;
      const answer = cleanAnswer(question, value);
      if (!answer) return false;
      if (typed(question) && !answer.text) delete copy.answers[index];
      else copy.answers[index] = answer;
      return true;
    },
    submit(id) {
      const copy = writable(id);
      if (copy) copy.submitted = now();
      return !!copy;
    },
    // L'eleve a quitte la page : signale au professeur, et l'eleve en est prevenu.
    away(id) {
      const copy = writable(id);
      if (copy) copy.away++;
      return !!copy;
    },
    close() { closed = true; },
    release() { closed = true; released = true; },
    override(id, index, value) {
      const copy = copies.get(id);
      if (!copy || !exam.questions[index] || !(value === null || typeof value === 'boolean')) return false;
      if (value === null) delete copy.overrides[index];
      else copy.overrides[index] = value;
      return true;
    },
    teacherView() {
      return {
        title: exam.title, female: exam.female, open: open(), released, left: left(), questions: exam.questions,
        students: [...copies].map(([id, c]) => ({
          id, name: c.name, answers: c.answers, overrides: c.overrides, away: c.away, submitted: !!c.submitted,
          answered: Object.keys(c.answers).length,
          seconds: c.submitted ? Math.round((c.submitted - c.joined) / 1000) : null,
          ...score(exam, c.answers, c.overrides),
        })),
      };
    },
    studentView(id) {
      const copy = copies.get(id);
      const view = { title: exam.title, female: exam.female, count: exam.questions.length, minutes: exam.minutes, open: open(), released, left: left() };
      if (!copy) return view;
      view.me = { name: copy.name, answers: copy.answers, submitted: !!copy.submitted };
      view.questions = exam.questions.map(publicQuestion);
      if (released) {
        view.result = { ...score(exam, copy.answers, copy.overrides), solutions: exam.questions.map(solution), targets: exam.questions.map(q => q.els || []) };
      }
      return view;
    },
  };
}

// ---- Export pour un tableur (separateur « ; », attendu par Excel en francais).
// Une case qui commence comme une formule est neutralisee : un nom d'eleve n'execute rien.
const cell = value => {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
const decimal = n => String(n).replace('.', ',');

const given = (q, answer) => (!answer ? '' : finds(q.type) ? answer.name || `pièce ${answer.part}` : typed(q) ? answer.text : q.choices[answer.choice]);

export function toCsv(results) {
  const { questions, students } = results;
  const head = ['Nom', 'Note sur 20', 'Points', 'Barème', 'Réponses données', 'Copie rendue', 'Durée (min)', 'Sorties de la page',
    ...questions.flatMap((q, i) => [`Q${i + 1} points`, `Q${i + 1} réponse`])];
  const rows = [...students].sort((a, b) => a.name.localeCompare(b.name, 'fr')).map(s => [
    s.name, decimal(s.note), s.points, s.total, s.answered, s.submitted ? 'oui' : 'non', s.seconds === null ? '' : decimal(Math.round(s.seconds / 6) / 10), s.away,
    ...questions.flatMap((q, i) => [s.marks[i] ? q.points : 0, given(q, s.answers[i])]),
  ]);
  const legend = questions.map((q, i) => [`Q${i + 1}`, TYPES[q.type], q.prompt, solution(q)]);
  return `\uFEFF${[head, ...rows, [], ['Question', 'Type', 'Énoncé', 'Réponse attendue'], ...legend].map(r => r.map(cell).join(';')).join('\r\n')}\r\n`;
}
