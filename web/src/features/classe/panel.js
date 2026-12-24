// Classe en direct : s'active seulement quand la page est servie par « npm run classe » avec une cle ou un code.
import { desktop } from '../../data/loader.js';
import { app, state } from '../../core/app.js';
import { $, el } from '../../core/dom.js';
import { toast } from '../../core/toast.js';
import { label, fold } from '../../core/text.js';
import { concepts, conceptOfPart, muscleFor } from '../../body/concepts.js';
import { inStudio } from '../../body/modes.js';
import { drawQr } from '../share.js';
import { screen, createFollower } from './common.js';
import { identifyChoices, neighbours, percentages } from './quiz.js';

const LETTERS = 'ABCDEF';
const post = (url, body, headers = {}) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

function listen(url, onState) {
  const source = new EventSource(url);
  source.onmessage = e => onState(JSON.parse(e.data));
  source.onopen = () => { $('classe-status').textContent = ''; };
  source.onerror = () => { $('classe-status').textContent = 'Connexion à la séance perdue, nouvelle tentative…'; };
  return source;
}

const bars = (box, question, counts, pick) => {
  const shares = percentages(counts || []);
  box.replaceChildren(...question.choices.map((choice, i) => {
    const row = el(pick ? 'button' : 'div', null, { className: 'answer' });
    row.append(el('b', LETTERS[i]), el('span', choice));
    if (counts) {
      row.style.setProperty('--share', `${shares[i]}%`);
      row.append(el('small', `${counts[i]}`));
    }
    if (question.correct === i) row.classList.add('correct');
    pick?.(row, i);
    return row;
  }));
};

// ---- Professeur
async function teach(token) {
  const headers = { 'x-prof': token };
  const info = await (await fetch('classe/info', { headers })).json();
  if (!info.join) return toast('Ouvrez la page du professeur sur l’ordinateur qui fait tourner la classe.');

  const panel = $('classe'), pill = $('classe-pill');
  // Panneau ouvert, la fiche et le lecteur de physiologie se decalent pour rester utilisables.
  const open = value => { panel.hidden = !value; pill.hidden = value; document.body.classList.toggle('teaching', value); };
  $('classe-fold').onclick = () => open(false);
  pill.onclick = () => open(true);
  open(true);

  const links = info.join.length ? info.join : [];
  const show = url => {
    $('classe-url').textContent = url || 'Aucun réseau local détecté';
    $('classe-qr').hidden = !url;
    if (url) drawQr($('classe-qr'), url);
  };
  $('classe-address').replaceChildren(...links.map(u => el('option', new URL(u).host, { value: u })));
  $('classe-address').hidden = links.length < 2;
  $('classe-address').onchange = e => show(e.target.value);
  show(links[0]);

  const send = async body => {
    try {
      const response = await post('classe/prof', body, headers);
      if (!response.ok) toast('La séance a refusé cet envoi.');
      return response.ok;
    } catch {
      toast('La séance ne répond plus.');
      return false;
    }
  };

  // L'ecran est transmis des qu'il change, au plus trois fois par seconde.
  let sent = '', sending = false;
  setInterval(async () => {
    if (sending || !$('classe-share').checked || app.viewer.loading) return;
    const now = screen();
    const text = now && JSON.stringify(now);
    if (!text || text === sent) return;
    sending = true;
    if (await send({ screen: now })) sent = text;
    sending = false;
  }, 330);

  const inputs = [...$('classe-choices').querySelectorAll('input[type="text"]')];
  const radios = [...$('classe-choices').querySelectorAll('input[type="radio"]')];
  const ask = (text, choices, correct, hideNames) => send({ question: { text, choices, correct, hideNames } });
  $('classe-ask').onsubmit = e => {
    e.preventDefault();
    const filled = inputs.map((input, i) => [input.value.trim(), radios[i].checked]).filter(([v]) => v);
    const title = $('classe-question').value.trim();
    if (!title || filled.length < 2) return toast('Il faut une question et au moins deux réponses.');
    const correct = filled.findIndex(([, checked]) => checked);
    ask(title, filled.map(([v]) => v), correct < 0 ? null : correct, false);
  };
  $('classe-identify').onclick = async () => {
    const quiz = identify();
    if (!quiz) return toast('Sélectionnez d’abord une structure.');
    // L'ecran part avant la question : les eleves voient la structure designee.
    const now = screen();
    if (now) await send({ screen: now });
    ask('Quelle est la structure mise en évidence ?', quiz.choices, quiz.correct, true);
  };
  $('classe-reveal').onclick = () => send({ reveal: true });
  $('classe-clear').onclick = () => send({ question: null });
  $('classe-end').onclick = async () => {
    if (!await send({ end: true })) return;
    $('classe-status').textContent = desktop ? 'Séance terminée. Menu « Classe », puis « Terminer la classe ».' : 'Séance terminée. Fermez la fenêtre du serveur.';
    source.close();
  };

  const source = listen(`classe/events?prof=${encodeURIComponent(token)}`, s => {
    const count = `${s.students} élève${s.students > 1 ? 's' : ''} connecté${s.students > 1 ? 's' : ''}`;
    $('classe-count').textContent = count;
    pill.textContent = `Classe · ${count}`;
    $('classe-live').hidden = !s.question;
    if (!s.question) return;
    $('classe-asked').textContent = `${s.question.text} (${s.answered} réponse${s.answered > 1 ? 's' : ''})`;
    bars($('classe-results'), s.question, s.counts);
    $('classe-reveal').disabled = s.revealed || s.question.correct === null;
  });
}

// La structure selectionnee et trois de ses voisines.
function identify() {
  const make = (answer, candidates) => identifyChoices(answer, neighbours(answer, candidates, fold), fold);
  if (inStudio()) {
    const { studio } = app;
    const [first] = studio.state.selection;
    if (first === undefined) return null;
    const { parts } = studio.organ, here = studio.viewer.parts[first].center;
    return make(studio.nameOfPart(first), parts.flatMap((p, i) => (p.shell || p.unverified ? []
      : [{ name: studio.nameOfPart(i), distance: studio.viewer.parts[i].center.distanceTo(here) }])));
  }
  const [first] = state.selection;
  if (first === undefined) return null;
  const concept = state.concept || conceptOfPart(first);
  const layer = app.meta.parts[first].layer, here = app.viewer.parts[first].center;
  const near = c => Math.min(...c.els.map(i => app.viewer.parts[i]?.center.distanceTo(here) ?? Infinity));
  // Meme systeme et meme nombre de pieces (une paire face a des paires) ; face a un muscle, rien que des muscles.
  const muscle = muscleFor(concept);
  return make(label(concept), concepts.filter(c => c.fr && c.els.length === concept.els.length && !c.els.includes(first)
    && c.els.every(i => app.meta.parts[i].layer === layer) && (!muscle || muscleFor(c)))
    .map(c => ({ name: label(c), distance: near(c) })));
}

// ---- Eleve
function learn(code) {
  const card = $('classe-student');
  const follow = createFollower();
  let id;
  try { id = sessionStorage.getItem('anatomia.classe'); } catch { /* sans memoire */ }
  if (!id) {
    id = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(36).padStart(2, '0')).join('');
    try { sessionStorage.setItem('anatomia.classe', id); } catch { /* sans memoire */ }
  }
  let following = true, latest = null, asked = 0, chosen = null;
  card.hidden = false;
  document.body.classList.add('pupil');

  const pause = () => {
    if (!following || !latest) return;
    following = false;
    $('classe-resume').hidden = false;
  };
  for (const canvas of [$('view'), $('studio-view')]) {
    canvas?.addEventListener('pointerdown', pause);
    canvas?.addEventListener('wheel', pause, { passive: true });
  }
  $('classe-resume').onclick = () => {
    following = true;
    $('classe-resume').hidden = true;
    follow.forget();
    if (latest) follow.follow(latest);
  };
  // Sur telephone, la vue 3D remonte au-dessus de la question pour que rien ne soit cache.
  let asking = false;
  const room = () => {
    const value = !$('classe-quiz').hidden && !card.classList.contains('small');
    if (value === asking) return;
    asking = value;
    document.body.classList.toggle('asking', value);
    window.dispatchEvent(new Event('resize'));
    if (latest && following) follow.follow(latest);
  };
  $('classe-small').onclick = () => { card.classList.toggle('small'); room(); };

  const answer = async (question, choice) => {
    try {
      const response = await post('classe/rep', { code, id, question, choice });
      if (!response.ok) return toast('Réponse non prise en compte.');
      chosen = choice;
      render();
    } catch { toast('La séance ne répond plus.'); }
  };

  let current = null;
  function render() {
    const s = current, q = s.question;
    $('classe-quiz').hidden = !q;
    document.body.classList.toggle('hide-names', !!q?.hideNames && !s.revealed);
    setTimeout(room);
    $('classe-title').textContent = s.ended ? 'La séance est terminée' : following ? 'Classe en direct' : 'Vous explorez librement';
    if (!q) return;
    if (q.id !== asked) { asked = q.id; chosen = null; card.classList.remove('small'); }
    $('classe-prompt').textContent = q.text;
    bars($('classe-answers'), q, s.revealed ? s.counts : null, (row, i) => {
      row.classList.toggle('mine', chosen === i);
      row.disabled = s.revealed;
      row.onclick = () => answer(q.id, i);
    });
    $('classe-note').textContent = s.revealed
      ? (q.correct === null ? '' : chosen === q.correct ? 'Bonne réponse.' : chosen === null ? 'Voici la réponse.' : 'Ce n’était pas la bonne réponse.')
      : chosen === null ? 'Touchez votre réponse.' : 'Réponse envoyée, modifiable jusqu’à la correction.';
  }

  const source = listen(`classe/events?code=${encodeURIComponent(code)}&id=${id}`, s => {
    current = s;
    latest = s.screen;
    render();
    if (s.screen && following) follow.follow(s.screen);
    if (s.ended) source.close();
  });
}

export function bindClasse() {
  const params = new URLSearchParams(location.hash.slice(1));
  const token = params.get('prof'), code = params.get('classe');
  if (!token && !code) return false;
  const fail = () => toast('Aucune classe en direct à cette adresse.');
  if (token) teach(token).catch(fail);
  else learn(code.toUpperCase());
  return true;
}
