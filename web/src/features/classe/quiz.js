// Questions de la classe en direct (fonctions pures).

const sided = name => /\b(gauche|droite?)\b/i.test(name);

// Des pieges plausibles : des structures voisines, nommees comme la bonne reponse (avec ou sans cote).
// candidates : [{ name, distance }].
export function neighbours(answer, candidates, fold = s => s, keep = 9) {
  const seen = new Set([fold(answer)]);
  const sorted = [...candidates].sort((a, b) => a.distance - b.distance);
  const alike = sorted.filter(c => sided(c.name) === sided(answer));
  return (alike.length >= 3 ? alike : sorted).map(c => c.name).filter(n => !seen.has(fold(n)) && seen.add(fold(n))).slice(0, keep);
}

// La bonne reponse et jusqu'a trois autres noms distincts, dans un ordre tire au sort.
export function identifyChoices(answer, names, fold = s => s, random = Math.random) {
  const seen = new Set([fold(answer)]);
  const others = names.filter(n => !seen.has(fold(n)) && seen.add(fold(n)));
  if (!others.length) return null;
  const choices = [];
  while (choices.length < 3 && others.length) choices.push(others.splice(Math.floor(random() * others.length), 1)[0]);
  const correct = Math.floor(random() * (choices.length + 1));
  choices.splice(correct, 0, answer);
  return { choices, correct };
}

export function percentages(counts) {
  const total = counts.reduce((a, b) => a + b, 0);
  return counts.map(n => (total ? Math.round(n / total * 100) : 0));
}
