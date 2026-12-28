// Regles de la seance du jour, sans navigateur.
export const LENGTH = 10;
export const dayOf = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

// Jours de suite, aujourd'hui compris s'il est fait : une journee en cours ne casse pas la serie.
export function streak(days, today = new Date()) {
  const at = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  if (!days[dayOf(at)]) at.setDate(at.getDate() - 1);
  let count = 0;
  while (days[dayOf(at)]) { count++; at.setDate(at.getDate() - 1); }
  return count;
}

// Le meme jour propose la meme liste de nouveautes ; les systemes alternent.
export const mix = (text, seed) => { let h = seed; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
export function compose({ late, wrong, fresh, seed, length = LENGTH }) {
  const chosen = [], add = (list, limit) => { for (const c of list) { if (chosen.length >= length || limit <= 0) return; if (!chosen.includes(c)) { chosen.push(c); limit--; } } };
  add(late, 5);
  add(wrong, 3);
  const layers = new Map();
  for (const c of [...fresh].sort((a, b) => mix(a.en, seed) - mix(b.en, seed))) (layers.get(c.layer) || layers.set(c.layer, []).get(c.layer)).push(c);
  const turns = [...layers.values()], woven = [];
  for (let n = 0; turns.some(t => t[n]); n++) for (const t of turns) if (t[n]) woven.push(t[n]);
  add(woven, length);
  // Peu de nouveautes restantes : le reste vient de ce qui est du.
  add([...late, ...wrong], length);
  return chosen;
}

