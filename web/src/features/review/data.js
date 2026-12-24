// Remarques d'un relecteur : format, comptes, export et import. Fonctions sans interface (testables).
// L'application ne « valide » rien d'elle-meme : ce fichier ne fait que garder ce qu'une personne a saisi.

export const VERDICTS = { ok: 'Exact', fix: 'À corriger', doubt: 'Je doute' };
export const KINDS = { nom: 'Noms du corps', organe: 'Noms des organes', muscle: 'Fiches de muscles', anatomie: 'Fiches d’anatomie', fiche: 'Fiches d’organes', physio: 'Physiologie' };

export const emptyReview = () => ({ reviewer: { name: '', role: '' }, entries: {} });
export const kindOf = key => key.slice(0, key.indexOf(':'));

// Une entree garde le texte relu : s'il change ensuite, la remarque porte sur l'ancienne version.
export function record(review, key, shown, change, at = new Date().toISOString()) {
  const entry = { verdict: '', comment: '', ...review.entries[key], ...change, shown, at };
  if (!entry.verdict && !entry.comment.trim()) delete review.entries[key];
  else review.entries[key] = entry;
  return review;
}

export const outdated = (entry, shown) => !!entry && entry.shown !== shown;

export function stats(review, totals) {
  return Object.keys(KINDS).map(kind => {
    const mine = Object.entries(review.entries).filter(([key, e]) => kindOf(key) === kind && e.verdict);
    const count = verdict => mine.filter(([, e]) => e.verdict === verdict).length;
    return { kind, title: KINDS[kind], total: totals[kind] || 0, done: mine.length, ok: count('ok'), fix: count('fix'), doubt: count('doubt') };
  });
}

// Un tableur ne doit jamais executer une cellule saisie par quelqu'un (=, +, -, @).
const cell = value => {
  const text = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function toCSV(review) {
  const { name, role } = review.reviewer;
  const rows = [['Catégorie', 'Identifiant', 'Texte relu', 'Avis', 'Correction ou remarque', 'Relu par', 'Qualité déclarée', 'Date']];
  for (const [key, e] of Object.entries(review.entries).sort(([a], [b]) => a.localeCompare(b))) {
    rows.push([KINDS[kindOf(key)], key, e.shown, VERDICTS[e.verdict] || '', e.comment, name, role, e.at.slice(0, 10)]);
  }
  // Le BOM fait lire les accents correctement par Excel.
  return '\uFEFF' + rows.map(row => row.map(cell).join(';')).join('\r\n') + '\r\n';
}

export const toJSON = review => JSON.stringify({ format: 'anatomia-relecture', version: 1, ...review }, null, 2);

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

// Lecture prudente d'un fichier recu : seuls les champs attendus, bornes, sont repris.
export function fromJSON(source) {
  const data = JSON.parse(source);
  if (data?.format !== 'anatomia-relecture' || typeof data.entries !== 'object' || !data.entries) throw new Error('format inconnu');
  const review = emptyReview();
  review.reviewer = { name: text(data.reviewer?.name, 120), role: text(data.reviewer?.role, 160) };
  for (const [key, e] of Object.entries(data.entries).slice(0, 20000)) {
    if (!KINDS[kindOf(key)] || key.length > 300 || !e || typeof e !== 'object') continue;
    review.entries[key] = {
      verdict: VERDICTS[e.verdict] ? e.verdict : '', comment: text(e.comment, 4000),
      shown: text(e.shown, 4000), at: text(e.at, 30) || new Date(0).toISOString(),
    };
  }
  return review;
}

// Reunit deux relectures : pour un meme element, la remarque la plus recente l'emporte.
export function merge(mine, other) {
  const out = { reviewer: mine.reviewer.name ? mine.reviewer : other.reviewer, entries: { ...mine.entries } };
  for (const [key, e] of Object.entries(other.entries)) {
    if (!out.entries[key] || out.entries[key].at < e.at) out.entries[key] = e;
  }
  return out;
}
