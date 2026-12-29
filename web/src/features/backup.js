// « Mes données » : enregistrer la sauvegarde, la restaurer sur un autre appareil, revenir en arriere.
import { $ } from '../core/dom.js';
import { pack, restore, undo, unpack } from '../core/backup.js';
import { saveBlob } from '../core/save.js';
import { read } from '../core/store.js';
import { toast } from '../core/toast.js';
import { VERSION } from '../data/loader.js';
import { addCommands } from './commands.js';

let waiting = null;
const NAMES = { progression: 'progression', revision: 'révisions', notes: 'notes', lessons: 'cours', exams: 'examens', review: 'relecture', seances: 'séances', prefs: 'réglages', carnet: 'carnet d’explorateur', jeux: 'étoiles des jeux', enquetes: 'enquêtes et schémas' };
const listed = data => Object.keys(data).map(k => NAMES[k.replace('anatomia.', '')]).filter(Boolean).join(', ');

export async function saveData() {
  const day = new Date().toLocaleDateString('sv');
  try {
    if (await saveBlob(new Blob([pack(localStorage, VERSION.slice(3))], { type: 'application/json' }), `anatomia-md-sauvegarde-${day}.json`)) toast('Sauvegarde enregistrée. Ouvrez-la sur l’autre appareil avec « Restaurer ».');
  } catch (error) { console.error(error); toast('La sauvegarde n’a pas pu être enregistrée.'); }
}

function forget() {
  waiting = null;
  $('data-confirm').hidden = true;
}
async function receive(file) {
  if (!file) return;
  try {
    waiting = unpack(await file.text());
    const date = new Date(waiting.date), when = Number.isNaN(date.getTime()) ? '' : ` du ${date.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}`;
    $('data-text').textContent = `Sauvegarde${when} : ${listed(waiting.data) || 'réglages'}. Elle remplacera les données de cet appareil.`;
    $('data-confirm').hidden = false;
    $('data-yes').focus();
  } catch (error) {
    console.info('Sauvegarde refusée :', error.message);
    toast('Ce fichier n’est pas une sauvegarde d’Anatomia MD.');
  }
}

export function bindBackup() {
  $('data-save').onclick = saveData;
  $('data-open').onclick = () => $('data-file').click();
  $('data-file').onchange = e => { receive(e.target.files[0]); e.target.value = ''; };
  $('data-no').onclick = forget;
  $('data-yes').onclick = () => {
    if (!waiting) return;
    try { restore(localStorage, waiting.data); location.reload(); } catch { toast('Place insuffisante : les données de cet appareil sont inchangées.'); forget(); }
  };
  $('data-undo').hidden = !read('anatomia.avant', null);
  $('data-undo').onclick = () => { if (undo(localStorage)) location.reload(); };
  addCommands(() => [
    { group: 'Mes données', title: 'Enregistrer une sauvegarde', keywords: 'exporter progression notes telephone', run: saveData },
    { group: 'Mes données', title: 'Restaurer une sauvegarde', keywords: 'importer progression notes telephone', run: () => { if ($('prefs').hidden) $('btn-look').click(); $('data-open').scrollIntoView({ block: 'center' }); $('data-file').click(); } },
  ]);
}
