// Choix du niveau scolaire, et verrou de l'enseignant.
import { app } from '../core/app.js';
import { $, el } from '../core/dom.js';
import { LEVELS, child, level } from '../core/level.js';
import { read, write } from '../core/store.js';
import { toast } from '../core/toast.js';
import { addCommands } from './commands.js';

const LOCK = 'anatomia.verrou';
const locked = () => !!read(LOCK, null);
const ABOUT = { primaire: 'Un écran à part : des mondes à toucher, des jeux, un carnet', college: 'Des enquêtes, un labo de l’effort, des schémas à légender', lycee: 'Des expériences à mener et à exploiter, les fiches complètes', universite: 'Fiches complètes, cas cliniques, examens, cours' };
const print = async (code, salt) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + code)))].map(b => b.toString(16).padStart(2, '0')).join('');

// Demande le code ; faux si la personne renonce.
function askCode(text) {
  const dialog = $('lock');
  $('lock-text').textContent = text;
  $('lock-code').value = '';
  dialog.showModal();
  return new Promise(done => {
    let code = '';
    $('lock-form').onsubmit = e => { e.preventDefault(); code = $('lock-code').value; dialog.close(); };
    $('lock-cancel').onclick = () => dialog.close();
    dialog.addEventListener('close', () => done(code), { once: true });
  });
}
async function opened(text) {
  const lock = read(LOCK, null);
  if (!lock) return true;
  const code = await askCode(text);
  if (!code) return false;
  if (await print(code, lock.salt) === lock.hash) return true;
  toast('Ce n’est pas le bon code.');
  return false;
}

export async function setLevel(id) {
  if (!LEVELS[id] || id === level || !await opened('Le niveau est verrouillé. Entrez le code pour le changer.')) return;
  app.prefs.set('level', id);
  location.reload();
}
async function toggleLock() {
  if (locked()) {
    if (!await opened('Entrez le code pour retirer le verrou.')) return;
    localStorage.removeItem(LOCK);
    toast('Verrou retiré.');
  } else {
    // Sans contexte sur (page servie en http sur un reseau), le navigateur ne donne pas le calcul d'empreinte.
    if (!crypto.subtle) return toast('Le verrou n’est pas disponible sur cette adresse non sécurisée.');
    const code = await askCode('Choisissez un code de 4 à 8 chiffres. Il sera demandé pour changer de niveau sur cet appareil.');
    if (!code) return;
    const salt = crypto.randomUUID();
    write(LOCK, { salt, hash: await print(code, salt) });
    toast(`Niveau « ${LEVELS[level]} » verrouillé.`);
  }
  render();
}

function render() {
  for (const box of [$('level-pick'), $('intro-level')]) box.replaceChildren(...Object.entries(LEVELS).map(([id, name]) => {
    const button = el('button', box.id === 'level-pick' ? name : null, { type: 'button', className: id === level ? 'on' : '', onclick: () => setLevel(id) });
    button.dataset.level = id;
    if (box.id !== 'level-pick') button.append(el('b', name), el('small', ABOUT[id]));
    button.setAttribute('aria-pressed', String(id === level));
    return button;
  }));
  $('level-lock').textContent = locked() ? 'Retirer le verrou' : 'Verrouiller le niveau';
  $('level-now').textContent = `Niveau : ${LEVELS[level]}${locked() ? ' (verrouillé)' : ''}`;
}

// Quelques consignes de l'interface, dites a un enfant.
const YOUNG = { 'home-hint': 'Touche une partie du corps pour savoir à quoi elle sert, ou pose une question.' };

export function bindLevel() {
  render();
  if (child) for (const [id, text] of Object.entries(YOUNG)) $(id).textContent = text;
  $('level-lock').onclick = toggleLock;
  $('level-now').onclick = () => { if ($('prefs').hidden) $('btn-look').click(); $('prefs').scrollTop = 0; };
  addCommands(() => Object.entries(LEVELS).filter(([id]) => id !== level).map(([id, name]) => ({ group: 'Niveau', title: `Explications : ${name}`, keywords: 'enfant eleve ecole niveau', run: () => setLevel(id) })));
}
