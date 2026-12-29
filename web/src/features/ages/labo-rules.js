// Modele simple du corps a l'effort : valeurs arrondies, vraisemblables pour un jeune en bonne sante. Une simulation, pas une mesure.
const mix = (a, b, e) => a + (b - a) * e;
// effort de 0 (repos) a 1 (sprint) : battements et respirations par minute, litres d'air par respiration.
export const goal = e => ({ heart: mix(75, 190, e), breath: mix(15, 45, e), litres: mix(0.5, 2, e) });
// Le corps met du temps a s'adapter, et plus encore a recuperer (constantes en secondes simulees).
export function step(now, e, seconds) {
  const aim = goal(e), out = {};
  for (const k of Object.keys(aim)) { const slow = aim[k] > now[k] ? 25 : 55; out[k] = aim[k] + (now[k] - aim[k]) * Math.exp(-seconds / slow); }
  return out;
}
export const airPerMinute = now => now.breath * now.litres;
