// Examen en cours, cote professeur : copies, notes, correction a la main, export.
import { app } from '../../core/app.js';
import { female } from '../../body/sex.js';
import { $, el } from '../../core/dom.js';
import { label } from '../../core/text.js';
import { read, write } from '../../core/store.js';
import { toCsv, finds, typed, solution } from '../../../../shared/exam.mjs';

const KEY = 'anatomia.exam.resultats';
const comma = n => String(n).replace('.', ',');

// Une copie des dernieres notes reste sur cet ordinateur, si la seance est fermee avant l'export.
export const savedResults = () => read(KEY, null);
export const forgetResults = () => { try { localStorage.removeItem(KEY); } catch { /* rien a effacer */ } };

export function downloadResults(results) {
  const url = URL.createObjectURL(new Blob([toCsv(results)], { type: 'text/csv;charset=utf-8' }));
  el('a', null, { href: url, download: `notes-${results.title.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// Le nom de la piece touchee est relu ici : celui qu'envoie l'appareil d'un eleve n'est pas repris.
function named(exam) {
  if (exam.female !== female) return exam;
  for (const student of exam.students) {
    for (const answer of Object.values(student.answers)) if (app.meta.parts[answer.part]) answer.name = label(app.meta.parts[answer.part]);
  }
  return exam;
}

const given = (q, answer) => (!answer ? 'sans réponse' : finds(q.type) ? answer.name : typed(q) ? answer.text : q.choices[answer.choice]);

export function createResults(order) {
  let latest = null, opened = '', drawn = '';
  const arm = (button, text, run) => {
    button.onclick = () => {
      if (!button.dataset.sure) {
        button.dataset.sure = '1';
        button.textContent = 'Confirmer';
        setTimeout(() => { button.dataset.sure = ''; button.textContent = text; }, 3000);
        return;
      }
      button.dataset.sure = '';
      button.textContent = text;
      run();
    };
  };
  arm($('exam-close'), 'Clore la remise', () => order({ close: true }));
  arm($('exam-release'), 'Montrer la correction', () => order({ release: true }));
  arm($('exam-stop'), 'Retirer l’examen', () => order({ stop: true }));
  $('exam-csv').onclick = () => latest && downloadResults(latest);

  function detail(student) {
    const box = el('ol', null, { className: 'exam-copy' });
    box.append(...latest.questions.map((q, i) => {
      const right = student.marks[i];
      const toggle = el('button', right ? 'Juste' : 'Faux', {
        className: right ? 'right' : 'wrong', title: 'Changer la correction',
        onclick: () => order({ override: { id: student.id, q: i, value: !right } }),
      });
      toggle.setAttribute('aria-label', `Question ${i + 1} : ${right ? 'juste' : 'fausse'}, cliquer pour changer`);
      const row = el('li', null);
      row.append(el('span', `${i + 1}. ${given(q, student.answers[i])}`), toggle);
      if (!right) row.append(el('small', `Attendu : ${solution(q)}`));
      return row;
    }));
    return box;
  }

  function draw() {
    const { students, questions } = latest;
    $('exam-table').replaceChildren(...[...students].sort((a, b) => a.name.localeCompare(b.name, 'fr')).map(s => {
      const head = el('button', null, { className: 'exam-student' });
      head.append(el('span', s.name), el('small', `${s.answered}/${questions.length}${s.submitted ? ', rendue' : ''}${s.away ? `, ${s.away} sortie${s.away > 1 ? 's' : ''}` : ''}`), el('b', `${comma(s.note)}/20`));
      head.setAttribute('aria-expanded', String(opened === s.id));
      head.onclick = () => { opened = opened === s.id ? '' : s.id; draw(); };
      const row = el('div', null);
      row.append(head);
      if (opened === s.id) row.append(detail(s));
      return row;
    }));
  }

  return {
    update(exam) {
      latest = { ...named(exam), at: Date.now() };
      if (exam.students.length) write(KEY, { at: latest.at, title: exam.title, questions: exam.questions, students: exam.students });
      const n = exam.students.length, done = exam.students.filter(s => s.submitted).length;
      $('exam-run-status').textContent = `${exam.title} : ${n} copie${n > 1 ? 's' : ''}, ${done} rendue${done > 1 ? 's' : ''}. ${exam.released ? 'Correction publiée.' : exam.open ? 'En cours.' : 'Remise close.'}`;
      $('exam-close').disabled = !exam.open;
      $('exam-release').disabled = exam.released;
      $('exam-csv').disabled = !n;
      // La liste n'est redessinee que si les copies changent, pour ne pas perdre le clic en cours.
      const state = JSON.stringify(exam.students);
      if (state !== drawn) { drawn = state; draw(); }
    },
    clear() { latest = null; opened = drawn = ''; $('exam-table').replaceChildren(); },
  };
}
