// Comparaison sans casse ni accents, et noms affichables.
export const fold = s => s.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
// Langue des noms de structures (reglage « Noms des structures ») : les textes, eux, restent en francais.
export const names = { en: false };
export const french = item => cap(item.fr || item.en);
export const label = item => (names.en ? cap(item.en || item.fr) : french(item));
// Nom anglais sans la mention du cote : les fiches sont communes aux deux cotes.
export const baseName = en => en.replace(/\b(left|right)\b\s*| \((left|right)\)/g, '').replace(/\s+/g, ' ').trim();

// Note d'un nom (deja replie) face a une requete (deja repliee) : 0 si elle ne correspond pas.
export function score(name, query) {
  if (!name) return 0;
  return name === query ? 5 : name.startsWith(query) ? 4 : (' ' + name).includes(' ' + query) ? 3 : name.includes(query) ? 2
    : query.split(' ').every(w => name.includes(w)) ? 1 : 0;
}
