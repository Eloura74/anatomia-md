// Remet un fichier a la personne : telechargement dans un navigateur, partage du systeme sur telephone.
import { el } from './dom.js';
import { toast } from './toast.js';
import { call, native, platform } from './native.js';

const FOLDER = 'Anatomia MD';
const SLICE = 3 * 512 * 1024; // multiple de 3 : les morceaux en base64 se recollent sans raccord

const base64 = blob => new Promise((done, fail) => {
  const reader = new FileReader();
  reader.onload = () => done(reader.result.slice(reader.result.indexOf(',') + 1));
  reader.onerror = () => fail(reader.error);
  reader.readAsDataURL(blob);
});

// Ecrit par morceaux : une video entiere en base64 depasserait la memoire du pont.
export async function store(blob, path, directory) {
  let uri;
  for (let at = 0; at === 0 || at < blob.size; at += SLICE) {
    const data = await base64(blob.slice(at, at + SLICE));
    if (at === 0) ({ uri } = await call('Filesystem', 'writeFile', { path, data, directory, recursive: true }));
    else await call('Filesystem', 'appendFile', { path, data, directory });
  }
  return uri;
}

// Vrai si l'appelant peut annoncer « enregistre » ; faux si c'est deja dit, ou si la personne a renonce.
export async function saveBlob(blob, filename) {
  if (window.claude) {
    const downloads = await window.claude.use('downloads');
    if (!downloads) { toast('Le téléchargement n’est pas disponible dans cette vue.'); return false; }
    await downloads.save({ filename, data: blob });
    return true;
  }
  if (!native) {
    const url = URL.createObjectURL(blob);
    el('a', null, { href: url, download: filename }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return true;
  }
  // Android : une copie reste dans Documents, puis le partage s'ouvre. iPhone : le partage propose « Enregistrer dans Fichiers ».
  let uri = null;
  if (platform === 'android') {
    try { uri = await store(blob, `${FOLDER}/${filename}`, 'DOCUMENTS'); toast(`Enregistré dans Documents, dossier ${FOLDER}.`); } catch { /* acces refuse : partage seul */ }
  }
  uri ||= await store(blob, filename, 'CACHE');
  try { await call('Share', 'share', { title: filename, dialogTitle: filename, files: [uri] }); } catch (error) {
    if (!/cancel/i.test(String(error?.message || error))) throw error;
  }
  return false;
}
