// Modeles des laboratoires du lycee : calcul pur, teste hors navigateur. Simplifies : ils montrent un sens de variation, pas un patient.

// ---- Reflexe : delai en millisecondes, d'apres la longueur du trajet dessine (metres, aller) et la vitesse du message (m/s).
export const SYNAPSE = 1, PLATE = 1; // ms : relais dans la moelle, passage du nerf au muscle (ordre de grandeur)
export function reflexTimes(length, speed) {
  const travel = length / speed * 1000;
  return { cord: travel, out: travel + SYNAPSE, muscle: travel * 2 + SYNAPSE + PLATE };
}
// Force du choc de 0 a 1 : rien sous le seuil, puis une reponse qui grandit et plafonne.
export const reflexAnswer = (force, cut) => (cut || force < 0.2 ? 0 : 0.35 + 0.65 * Math.min(1, (force - 0.2) / 0.6));

// ---- Glycemie (g/L), hormones en part de leur maximum, heures.
export const PEOPLE = {
  sain: { label: 'Sans diabète', secretion: 1, response: 1, floor: 0.08, start: 0.9 },
  type1: { label: 'Diabète de type 1', secretion: 0.02, response: 1, floor: 0.62, start: 1.95 },
  type2: { label: 'Diabète de type 2', secretion: 0.6, response: 0.15, floor: 0.55, start: 1.4 },
};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const newBlood = who => ({ glucose: PEOPLE[who].start, insulin: 0.12 * PEOPLE[who].secretion, glucagon: 0.45, gut: 0, liver: 0.6 });
export function stepBlood(now, who, hours, { effort = 0, dose = 0 } = {}) {
  const { secretion, response, floor } = PEOPLE[who], next = { ...now };
  for (let left = hours; left > 1e-9; left -= 0.02) {
    const dt = Math.min(0.02, left), { glucose: g, insulin: i, glucagon: a, gut, liver } = next;
    const absorbed = gut * 1.15, aim = clamp((g - 0.72) / 0.75) * secretion + dose;
    const act = i * response;
    // Le foie puise dans sa reserve, puis fabrique du glucose : il ne s'arrete pas.
    const release = 0.62 * a * (1 - 0.85 * clamp(act * 1.6)) + 0.3 * effort * clamp((1.1 - g) / 0.4);
    const uptake = 0.2 * Math.min(1, g / 0.7) + 2.1 * act * g + effort * 0.42 * Math.min(1, g / 0.8), spill = Math.max(0, g - 1.8) * 0.55; // au-dela, du glucose passe dans l'urine
    next.glucose = clamp(g + (absorbed + release - uptake - spill) * dt, 0.3, 5);
    next.insulin = clamp(i + (aim - i) * dt * 4);
    next.glucagon = clamp(a + (clamp((1.35 - g) / 0.8, floor) - a) * dt * 4);
    next.gut = Math.max(0, gut - absorbed * dt);
    next.liver = clamp(liver + (0.5 * act * Math.max(0, g - 0.8) - release * 0.12) * dt, 0.08);
  }
  return next;
}

// ---- Sarcomere : part de contraction (0 a 1) -> longueurs en micrometres. Les filaments gardent la leur.
export const MYOSIN = 1.6, ACTIN = 1.0;
export function sarcomere(contraction) {
  const length = 2.4 - 0.55 * clamp(contraction);
  return { length, A: MYOSIN, I: length - MYOSIN, H: Math.max(0, length - 2 * ACTIN) };
}

// ---- Coeur a l'effort : volume ejecte a chaque battement (mL) et debit (L/min), valeurs arrondies.
export const strokeVolume = heart => 70 + 45 * clamp((heart - 75) / 75);
export const cardiacOutput = heart => heart * strokeVolume(heart) / 1000;
