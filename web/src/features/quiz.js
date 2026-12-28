// Exercices : series de dix questions, localiser (clic sur le modele) ou nommer (quatre propositions).
const $ = id => document.getElementById(id);
const shuffle = list => {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};
const node = (tag, text, props = {}) => Object.assign(document.createElement(tag), text == null ? props : { textContent: text, ...props });

// Propositions plausibles : d'abord les structures du meme ensemble, puis celles au nom proche.
export function distractors(target, pool, count = 3) {
  const head = name => name.split(' ')[0];
  const others = new Map();
  for (const item of pool) if (item.name !== target.name && !others.has(item.name)) others.set(item.name, item);
  const ranked = shuffle([...others.values()]).map(item => ({
    item, score: (item.group === target.group ? 2 : 0) + (head(item.name) === head(target.name) ? 1 : 0) + Math.random() * 1.2,
  })).sort((a, b) => b.score - a.score);
  return ranked.slice(0, count).map(r => r.item);
}

function createQuiz() {
  let session = null;
  const length = 10;

  // Sur petit ecran, le modele occupe la place laissee libre au-dessus du panneau.
  function fit() {
    document.body.style.setProperty('--quiz-room', `${Math.round(window.innerHeight - $('quiz').getBoundingClientRect().top)}px`);
    window.dispatchEvent(new Event('resize'));
  }

  const listeners = [], endings = [];
  const NAMES = { find: 'Localiser', name: 'Nommer', know: 'Comprendre' };
  const answerOf = target => target.answer || target.name;
  function start(hooks, kind) {
    bind();
    stop();
    const pool = hooks.pool(kind);
    // Une revision peut porter sur une seule structure : les autres propositions viennent d'ailleurs.
    if (pool.length < (hooks.others ? 1 : 4)) return false;
    const questions = shuffle(pool.slice()).filter((q, i, all) => all.findIndex(o => (o.question || o.name) === (q.question || q.name)) === i).slice(0, length);
    session = { hooks, kind, pool, questions, index: -1, score: 0, missed: [], answered: true };
    document.body.classList.add('quizzing');
    $('quiz').hidden = false;
    next();
    return true;
  }

  function next() {
    if (!session) return;
    // Bouton "Passer" : la question sautee compte comme manquee.
    if (session.index >= 0 && !session.answered) session.missed.push(session.questions[session.index]);
    session.index++;
    if (session.index >= session.questions.length) return recap();
    const target = session.questions[session.index];
    session.answered = false;
    $('quiz-recap').replaceChildren();
    $('quiz-kind').textContent = `${target.options ? NAMES.know : NAMES[session.kind]} · question ${session.index + 1} sur ${session.questions.length}`;
    $('quiz-text').textContent = target.question || (session.kind === 'find' ? `${document.documentElement.dataset.level === 'universite' ? 'Cliquez sur' : 'Trouve'} : ${target.name}` : document.documentElement.dataset.level === 'primaire' ? 'Comment s’appelle la partie allumée ?' : 'Quelle est la structure en surbrillance ?');
    const choices = target.options ? target.options.map(name => ({ name })) : session.kind === 'name' ? shuffle([target, ...distractors(target, session.hooks.others?.() || session.pool, session.hooks.wrong)]) : [];
    $('quiz-choices').replaceChildren(...choices.map(c => node('button', c.name, { onclick: e => choose(c, e.currentTarget) })));
    $('quiz-next').textContent = 'Passer';
    $('quiz-next').hidden = false;
    progress();
    fit();
    session.hooks.ask(target, session.kind);
  }

  function progress() {
    $('quiz-bar').style.width = `${(session.index + (session.answered ? 1 : 0)) / session.questions.length * 100}%`;
    $('quiz-score').textContent = `Score ${session.score} sur ${session.index + (session.answered ? 1 : 0)}`;
  }

  function settle(right, message) {
    const target = session.questions[session.index];
    session.answered = true;
    if (right) session.score++; else session.missed.push(target);
    for (const listener of listeners) listener(target, right);
    $('quiz-text').textContent = message;
    $('quiz-next').textContent = session.index === session.questions.length - 1 ? 'Voir le bilan' : 'Question suivante';
    progress();
  }

  function choose(choice, button) {
    if (!session || session.answered) return;
    const target = session.questions[session.index];
    const right = choice.name === answerOf(target);
    for (const b of $('quiz-choices').children) {
      b.disabled = true;
      if (b.textContent === answerOf(target)) b.classList.add('right');
    }
    if (!right) button.classList.add('wrong');
    settle(right, right ? `Exact : ${answerOf(target)}.` : `La réponse était : ${answerOf(target)}.`);
    session.hooks.reveal(target, right);
  }

  // Clic sur le modele pendant "Localiser".
  function picked(index, clickedName) {
    if (!session || session.kind !== 'find' || session.answered) return;
    const target = session.questions[session.index];
    const right = target.ids.has(index);
    settle(right, right ? `Exact : ${target.name}.` : `Non, c'est « ${clickedName} ». La bonne réponse est en surbrillance.`);
    session.hooks.reveal(target, right);
  }

  function recap() {
    const { score, questions, missed, hooks, kind } = session;
    session.answered = true;
    for (const listener of endings) listener(kind);
    hooks.clear();
    $('quiz-kind').textContent = 'Bilan';
    $('quiz-text').textContent = `${score} bonne${score > 1 ? 's' : ''} réponse${score > 1 ? 's' : ''} sur ${questions.length}.`;
    $('quiz-choices').replaceChildren();
    $('quiz-score').textContent = missed.length ? 'À revoir (cliquez pour afficher) :' : 'Aucune erreur.';
    const chips = node('div', null, { className: 'chips' });
    chips.append(...missed.filter((m, i) => missed.findIndex(o => o.name === m.name) === i).map(m => node('button', m.name, { onclick: () => { stop(); hooks.review(m); } })));
    $('quiz-recap').replaceChildren(chips);
    $('quiz-bar').style.width = '100%';
    const again = node('button', 'Recommencer', { className: 'wide', onclick: () => start(hooks, kind) });
    $('quiz-recap').append(again);
    $('quiz-next').hidden = true;
    // Le bilan peut montrer les noms : on rend les panneaux.
    document.body.classList.remove('quizzing');
    window.dispatchEvent(new Event('resize'));
  }

  function stop() {
    if (!session) return;
    const { hooks } = session;
    session = null;
    document.body.classList.remove('quizzing');
    $('quiz').hidden = true;
    window.dispatchEvent(new Event('resize'));
    hooks.clear();
  }

  let bound = false;
  function bind() {
    if (bound) return;
    bound = true;
    $('quiz-next').addEventListener('click', next);
    $('quiz-quit').addEventListener('click', stop);
  }
  return {
    start, stop, picked,
    onResult: listener => listeners.push(listener),
    onEnd: listener => endings.push(listener),
    get active() { return !!session; },
    get finding() { return !!session && session.kind === 'find'; },
    get answered() { return session?.answered; },
  };
}

// Un seul exercice a la fois, partage par le corps entier et les organes.
export const quiz = createQuiz();
