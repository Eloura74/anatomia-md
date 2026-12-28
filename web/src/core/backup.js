// Sauvegarde des donnees personnelles : un seul fichier, a emporter du PC au telephone. Rien ne passe par un serveur.
const PREFIX = 'anatomia.', FORMAT = 'anatomia-sauvegarde';
// La session de compte ne voyage pas ; l'etat d'avant une restauration non plus.
const PRIVATE = new Set(['anatomia.session', 'anatomia.avant', 'anatomia.verrou']);
// La qualite du rendu depend de l'appareil, pas de la personne.
const DEVICE = ['quality', 'still', 'level'];
const KNOWN = /^anatomia\.[a-z][a-z.-]{1,40}$/;
const MAX = 20 * 1024 * 1024;

const keys = storage => Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(k => k.startsWith(PREFIX) && !PRIVATE.has(k));
const parsed = text => { try { return JSON.parse(text); } catch { return text; } };

export function pack(storage, version, now = new Date()) {
  const data = {};
  for (const key of keys(storage).sort()) data[key] = parsed(storage.getItem(key));
  if (data['anatomia.prefs']) { data['anatomia.prefs'] = { ...data['anatomia.prefs'] }; for (const k of DEVICE) delete data['anatomia.prefs'][k]; }
  return JSON.stringify({ format: FORMAT, version: 1, app: version, date: now.toISOString(), data });
}

export function unpack(text) {
  if (text.length > MAX) throw new Error('trop gros');
  const file = JSON.parse(text);
  if (file?.format !== FORMAT || typeof file.data !== 'object' || !file.data) throw new Error('format inconnu');
  if (file.version !== 1) throw new Error('version plus récente');
  const data = Object.fromEntries(Object.entries(file.data).filter(([key]) => KNOWN.test(key) && !PRIVATE.has(key)));
  if (!Object.keys(data).length) throw new Error('aucune donnée');
  return { date: file.date, data };
}

// Remplace les donnees et garde l'etat precedent. En cas d'echec (place manquante), tout est remis.
export function restore(storage, data) {
  const before = Object.fromEntries(keys(storage).map(k => [k, storage.getItem(k)])), device = parsed(storage.getItem('anatomia.prefs') || '{}') || {};
  const put = values => { for (const k of keys(storage)) storage.removeItem(k); for (const [k, v] of Object.entries(values)) storage.setItem(k, v); };
  const next = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  if (data['anatomia.prefs']) next['anatomia.prefs'] = JSON.stringify({ ...data['anatomia.prefs'], ...Object.fromEntries(DEVICE.filter(k => k in device).map(k => [k, device[k]])) });
  try {
    storage.removeItem('anatomia.avant');
    put(next);
    storage.setItem('anatomia.avant', JSON.stringify(before));
  } catch (error) {
    storage.removeItem('anatomia.avant');
    put(before);
    throw error;
  }
}
export function undo(storage) {
  const before = parsed(storage.getItem('anatomia.avant') || 'null');
  if (!before) return false;
  for (const k of keys(storage)) storage.removeItem(k);
  for (const [k, v] of Object.entries(before)) storage.setItem(k, v);
  storage.removeItem('anatomia.avant');
  return true;
}
