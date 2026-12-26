// « Comprendre » et « Questions » d'un cas : signes, principes de prise en charge, synthese, limites, puis un questionnaire court.
// Tout vient de content/lexique/physiologie_fr.txt. Les reponses sont gardees sur l'appareil, telles que donnees.
import { $, el } from '../../core/dom.js';
import { canSpeak, hush, narrate } from '../speech.js';
import { noteCase } from '../learn/progress.js';

const shuffled = list => { const out = list.slice(); for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; };
let seek = null, text = null, quiz = null;

export function openTab(name) {
  for (const tab of $('physio-tabs').children) tab.setAttribute('aria-selected', String(tab.dataset.tab === name));
  document.body.dataset.scene = name;
  if (name !== 'animation') hush();
  $('physio-learn').hidden = name !== 'comprendre';
  $('physio-ask').hidden = name !== 'questions';
  if (name === 'questions' && !quiz) begin();
}
export function setupUnderstanding(scenario, goTo) {
  text = scenario; seek = goTo; quiz = null;
  const has = !!(scenario?.facts?.length || scenario?.quiz?.length);
  $('physio-tabs').hidden = !has;
  openTab('animation');
  $('physio-learn').replaceChildren(...(scenario?.facts || []).flatMap(({ title, text: body }) => [el('h3', title), ...(title === 'À retenir' ? [Object.assign(el('ul'), {})] : [el('p', body)])]));
  const list = $('physio-learn').querySelector('ul');
  if (list) list.append(...scenario.facts.find(f => f.title === 'À retenir').text.split(' ; ').map(t => el('li', t.charAt(0).toUpperCase() + t.slice(1))));
  if (has && canSpeak()) $('physio-learn').append(el('button', 'Écouter', { className: 'wide', onclick: () => { hush(); narrate([...$('physio-learn').querySelectorAll('p, li')].map(node => ({ text: node.textContent, node }))); } }));
}
function begin() {
  quiz = { questions: shuffled(text.quiz), at: 0, right: 0 };
  ask();
}
function ask() {
  const { questions, at, right } = quiz, box = $('physio-ask');
  if (at >= questions.length) {
    noteCase(text.id, right, questions.length);
    const again = el('button', 'Recommencer', { className: 'wide', onclick: begin }), back = el('button', 'Revoir l’animation', { className: 'wide primary', onclick: () => { openTab('animation'); seek(0); } });
    return box.replaceChildren(el('h3', `${right} bonne${right > 1 ? 's' : ''} réponse${right > 1 ? 's' : ''} sur ${questions.length}`), el('p', right === questions.length ? 'Tout est juste.' : 'Revoyez les étapes manquées, puis recommencez.'), back, again);
  }
  const q = questions[at], options = shuffled([q.right, ...q.wrong]), result = el('p', '', { className: 'answer' }), next = el('button', at === questions.length - 1 ? 'Voir le résultat' : 'Question suivante', { className: 'wide primary', hidden: true, onclick: () => { quiz.at++; ask(); } });
  result.setAttribute('role', 'status');
  const buttons = options.map(option => el('button', option, { className: 'wide', onclick: e => {
    const good = option === q.right;
    if (good) quiz.right++;
    for (const b of buttons) { b.disabled = true; if (b.textContent === q.right) b.classList.add('right'); }
    if (!good) e.currentTarget.classList.add('wrong');
    result.textContent = `${good ? 'Exact.' : 'Non.'} ${q.why}`;
    next.hidden = false;
    seek(q.at); // la scene montre l'instant qui repond a la question
  } }));
  box.replaceChildren(el('p', `Question ${at + 1} sur ${questions.length}`, { className: 'meta' }), el('h3', q.question), ...buttons, result, next);
}
export function bindUnderstanding() { for (const tab of $('physio-tabs').children) tab.onclick = () => openTab(tab.dataset.tab); }
