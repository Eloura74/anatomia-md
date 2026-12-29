// Marche, course, saut : angles et activite musculaire en fonction du temps. Calcul pur, teste hors navigateur.
// Un cycle va d'un contact du pied droit au suivant (0 a 1) ; la jambe gauche a un demi-cycle d'avance.
// Reperes de phases et muscles : D. Thompson, University of Oklahoma (ouhsc.edu) et AAPM&R Knowledge NOW ; course : Mann et Hagy, 1980.
// Les courbes sont lissees et choisies pour la lecture : une allure plausible, pas la mesure d'une personne.
const RAD = Math.PI / 180;

// Courbe passant par des points [pourcentage, degres] : cubique monotone par morceaux, sans depassement.
function curve(points, loop = true) {
  const list = loop ? [[points.at(-2)[0] - 100, points.at(-2)[1]], ...points, [points[1][0] + 100, points[1][1]]] : points;
  const slope = list.map((_, i) => {
    if (!i || i === list.length - 1) return 0;
    const a = (list[i][1] - list[i - 1][1]) / (list[i][0] - list[i - 1][0]), b = (list[i + 1][1] - list[i][1]) / (list[i + 1][0] - list[i][0]);
    return a * b <= 0 ? 0 : 2 * a * b / (a + b);
  });
  return t => {
    const x = (loop ? ((t % 1) + 1) % 1 : Math.min(1, Math.max(0, t))) * 100;
    let i = list.findIndex(p => p[0] > x) - 1;
    if (i < 0) i = list.length - 2;
    const [x0, y0] = list[i], [x1, y1] = list[i + 1], h = x1 - x0, u = (x - x0) / h, v = 1 - u;
    return y0 * (1 + 2 * u) * v * v + slope[i] * h * u * v * v + y1 * u * u * (3 - 2 * u) - slope[i + 1] * h * u * u * v;
  };
}
const legs = (hip, knee, ankle, toes) => ({ hip: curve(hip), knee: curve(knee), ankle: curve(ankle), toes: curve(toes) });

// Flexion de la hanche et du genou, flexion dorsale de la cheville, extension des orteils.
const WALK = legs(
  [[0, 28], [12, 21], [30, 4], [50, -11], [60, -3], [75, 25], [86, 32], [100, 28]],
  [[0, 4], [12, 16], [30, 7], [40, 6], [50, 11], [62, 38], [72, 60], [86, 26], [96, 3], [100, 4]],
  [[0, 0], [12, -5], [20, -1], [30, 3], [40, 9], [47, 9], [54, 0], [63, -18], [76, -1], [88, 2], [100, 0]],
  [[0, 14], [10, 0], [36, 0], [52, 22], [61, 30], [70, 8], [85, 10], [100, 14]]);
const RUN = legs(
  [[0, 32], [14, 24], [36, -9], [44, -11], [64, 24], [82, 50], [92, 42], [100, 32]],
  [[0, 16], [14, 42], [34, 17], [50, 62], [64, 98], [77, 74], [93, 18], [100, 16]],
  [[0, 6], [16, 20], [35, -20], [46, -16], [70, 2], [100, 6]],
  [[0, 8], [10, 0], [22, 2], [35, 26], [45, 5], [100, 8]]);

const wave = t => Math.cos(t * Math.PI * 2);
function side(set, t, arm) {
  return { hip: set.hip(t), knee: set.knee(t), ankle: set.ankle(t), toes: set.toes(t), shoulder: arm.mid - arm.swing * wave(t), elbow: arm.elbow - arm.bend * wave(t) };
}
// Angles du corps a l'instant t, en radians.
const radians = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? v * RAD : radians(v)]));
const stride = (set, arm, trunk) => t => radians({
  right: side(set, t, arm), left: side(set, t + 0.5, arm),
  pelvis: { turn: trunk.turn * wave(t), tilt: trunk.lean * 0.4, list: trunk.list * Math.sin(t * Math.PI * 2) },
  trunk: { turn: -2.2 * trunk.turn * wave(t), tilt: trunk.lean * 0.6, list: -trunk.list * Math.sin(t * Math.PI * 2) },
});

// Saut : un seul elan, de la station debout a la station debout.
const J = Object.fromEntries(Object.entries({
  hip: [[0, 0], [8, 0], [30, 66], [36, 66], [46, 2], [60, 8], [66, 8], [78, 41], [94, 0], [100, 0]],
  knee: [[0, 0], [8, 0], [30, 92], [36, 92], [46, 2], [56, 18], [66, 12], [78, 64], [94, 0], [100, 0]],
  ankle: [[0, 0], [8, 0], [30, 27], [36, 27], [46, -34], [58, -26], [66, -14], [78, 24], [94, 0], [100, 0]],
  toes: [[0, 0], [36, 0], [44, 26], [48, 0], [100, 0]],
  lean: [[0, 0], [8, 0], [30, 44], [36, 44], [47, 2], [66, 6], [78, 24], [94, 0], [100, 0]],
  shoulder: [[0, 0], [8, 0], [28, -38], [34, -38], [47, 92], [60, 84], [76, 28], [94, 0], [100, 0]],
  elbow: [[0, 8], [30, 22], [47, 24], [76, 30], [94, 8], [100, 8]],
}).map(([k, v]) => [k, curve(v, false)]));
function jump(t) {
  const one = { hip: J.hip(t), knee: J.knee(t), ankle: J.ankle(t), toes: J.toes(t), shoulder: J.shoulder(t), elbow: J.elbow(t) };
  return radians({ right: one, left: one, pelvis: { turn: 0, tilt: J.lean(t) * 0.6, list: 0 }, trunk: { turn: 0, tilt: J.lean(t) * 0.4, list: 0 } });
}

// `shots` : plan rapproche d'une etape, [segment suivi, taille du cadre en metres, angle en plus].
// Fenetres d'activite [debut, fin] en pourcentage ; une fenetre peut passer par 100.
const CALF = /gastrocnemius$|soleus$|tibialis posterior$/, SHIN = /tibialis anterior$|extensor (hallucis|digitorum) longus$|fibularis tertius$/;
const VASTI = /vastus (lateralis|medialis|intermedius)$/, RECTUS = /rectus femoris$/, HAMS = /semitendinosus$|semimembranosus$|long head of .* biceps femoris$/;
const MAX = /gluteus maximus$/, ABDUCT = /gluteus (medius|minimus)$|tensor fasciae latae$/, FLEX = /psoas major$|iliacus$/, ADD = /adductor (longus|brevis|magnus)$/, SPINE = /longissimus thoracis$|iliocostalis (lumborum|thoracis)$/;
const SOLE = /flexor digitorum brevis$|abductor hallucis$/;
const only = (side, re) => new RegExp(`(?=.*\\b${side}\\b).*(?:${re.source})`);

// ---- Mouvements ou les pieds ont une place imposee : la hanche et le genou s'en deduisent (walker.js, `reach`).
// ref : { ankle: [y, z], ball: [y, z] } du pied au repos ; les cibles sont en metres, dans le repere du corps.
const ease = x => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };
// Cheville quand l'avant du pied est en `ball` et que le talon se leve de `pitch`.
const heel = (ref, ball, pitch) => {
  const y = ref.ankle[0] - ref.ball[0], z = ref.ankle[1] - ref.ball[1], c = Math.cos(pitch), s = Math.sin(pitch);
  return [ball[0] + y * c - z * s, ball[1] + y * s + z * c];
};
export const STEP = { rise: 0.17, depth: 0.28, stance: 0.62 };
const LAND = { y: 0.2, z: 0.13 }; // ou se pose l'avant du pied, par rapport a sa place au repos
export function stairFoot(t, ref) {
  const { rise, depth, stance } = STEP, x = ((t % 1) + 1) % 1, at = u => [ref.ball[0] + LAND.y - 2 * rise * u, ref.ball[1] + LAND.z - 2 * depth * u];
  if (x < stance) { const pitch = 34 * RAD * ease((x - 0.44) / (stance - 0.44)); return { target: heel(ref, at(x), pitch), pitch, toes: pitch, ball: at(x), down: true }; }
  // Le pied quitte la marche, passe devant la suivante, et se pose deux marches plus haut.
  const u = (x - stance) / (1 - stance), e = ease(u), from = at(stance), to = at(0), pitch = 34 * RAD * (1 - ease(u / 0.45)) - 8 * RAD * Math.sin(Math.PI * u);
  const ball = [from[0] + (to[0] - from[0]) * ease(u / 0.8) + 0.075 * Math.sin(Math.PI * u), from[1] + (to[1] - from[1]) * (e * 0.8 + 0.2 * u * u)];
  return { target: heel(ref, ball, pitch), pitch, toes: 0, ball, down: false };
}
const arm = (shoulder, elbow, more) => ({ shoulder: shoulder * RAD, elbow: elbow * RAD, ...more });
const stairs = (t, ref) => ({
  root: [-0.012 + 0.012 * Math.cos(t * Math.PI * 4), 0.02],
  right: { ...stairFoot(t, ref), ...arm(-14 * wave(t) + 4, 26 - 8 * wave(t)) }, left: { ...stairFoot(t + 0.5, ref), ...arm(14 * wave(t) + 4, 26 + 8 * wave(t)) },
  pelvis: { turn: 0, tilt: 5 * RAD, list: 0 }, trunk: { turn: -5 * RAD * wave(t), tilt: 8 * RAD, list: 0 },
});
function squat(t, ref) {
  const u = ease(t / 0.44) * (1 - ease((t - 0.56) / 0.4)), foot = { target: ref.ankle, pitch: 0, toes: 0, ...arm(82 * u, 10 + 8 * u) };
  return { root: [-0.42 * u, -0.17 * u], right: foot, left: foot, pelvis: { turn: 0, tilt: 26 * RAD * u, list: 0 }, trunk: { turn: 0, tilt: 12 * RAD * u, list: 0 } };
}
const K = Object.fromEntries(Object.entries({
  hip: [[0, 0], [20, -20], [36, -30], [50, 24], [62, 68], [80, 24], [100, 0]], knee: [[0, 4], [18, 40], [38, 96], [50, 18], [60, 6], [82, 26], [100, 4]],
  ankle: [[0, 0], [30, -10], [44, -30], [60, -26], [84, 0], [100, 0]], turn: [[0, 0], [34, -16], [58, 14], [82, 4], [100, 0]],
  lean: [[0, 0], [34, 8], [56, -12], [80, 4], [100, 0]], left: [[0, 0], [34, 58], [58, -28], [82, 4], [100, 0]], right: [[0, 0], [34, -44], [58, 34], [82, 4], [100, 0]], root: [[0, 0], [34, -2], [56, 5], [80, 3], [100, 0]],
}).map(([k, v]) => [k, curve(v, false)]));
const kick = (t, ref) => ({
  root: [-0.022 * ease(t / 0.3) * (1 - ease((t - 0.75) / 0.25)), K.root(t) / 100],
  right: { hip: K.hip(t) * RAD, knee: K.knee(t) * RAD, ankle: K.ankle(t) * RAD, toes: 0, ...arm(K.right(t), 24, { close: 0.02 }) },
  left: { target: ref.ankle, pitch: 0, toes: 0, ...arm(K.left(t), 26, { close: -0.3 * ease(t / 0.3) * (1 - ease((t - 0.7) / 0.3)) }) },
  pelvis: { turn: K.turn(t) * RAD * 0.5, tilt: K.lean(t) * RAD * 0.4, list: 0 }, trunk: { turn: -K.turn(t) * RAD, tilt: K.lean(t) * RAD * 0.6, list: 0 },
});

export const GAITS = {
  escalier: {
    pose: stairs, placed: true, seconds: 2.3, flights: [], loop: true,
    phases: { pose: 0.05, montee: 0.24, relais: 0.52, passage: 0.8 },
    shots: { montee: ['right jambe', 1, 0.1] },
    active: [[VASTI, [96, 142]], [MAX, [98, 138]], [HAMS, [94, 132]], [ABDUCT, [98, 150]], [CALF, [34, 62]], [RECTUS, [2, 28], [60, 78]], [FLEX, [58, 88]], [SHIN, [62, 104]], [SPINE, [0, 14], [50, 64]], [SOLE, [30, 60]]],
  },
  accroupi: {
    pose: squat, placed: true, seconds: 4.2, flights: [], loop: false,
    phases: { descente: 0.25, bas: 0.5, remontee: 0.74 },
    shots: { bas: ['right cuisse', 1, 0.4] },
    active: [[VASTI, [8, 92]], [RECTUS, [14, 84]], [MAX, [16, 90]], [HAMS, [20, 86]], [SPINE, [10, 88]], [CALF, [18, 84]], [ABDUCT, [16, 84]], [ADD, [22, 78]]],
  },
  tir: {
    pose: kick, placed: true, seconds: 3.4, flights: [], loop: false, contact: 0.5,
    phases: { elan: 0.3, frappe: 0.49, suite: 0.64 },
    shots: { frappe: ['right jambe', 1.1, 0.2] },
    active: [[only('right', FLEX), [36, 66]], [only('right', RECTUS), [36, 62]], [only('right', VASTI), [40, 60]], [only('right', HAMS), [6, 34], [58, 82]], [only('right', MAX), [8, 32]], [only('right', CALF), [40, 62]],
      [only('left', VASTI), [10, 88]], [only('left', MAX), [12, 86]], [only('left', ABDUCT), [6, 92]], [only('left', CALF), [16, 84]], [only('left', HAMS), [14, 70]], [SPINE, [10, 74]]],
  },
  marche: {
    pose: stride(WALK, { mid: -2, swing: 17, elbow: 20, bend: 8 }, { turn: 5, lean: 3, list: 3 }), seconds: 1.9, flights: [], loop: true,
    phases: { appui: 0.06, portant: 0.22, poussee: 0.53, passage: 0.76, freinage: 0.94 },
    shots: { portant: ['right cuisse', 0.95, 0.2], poussee: ['right pied', 0.62, 0.9] },
    active: [[SHIN, [60, 112]], [VASTI, [92, 122]], [RECTUS, [96, 110], [52, 72]], [HAMS, [86, 110]], [MAX, [96, 112]], [ABDUCT, [97, 146]], [CALF, [14, 61]], [FLEX, [36, 76]], [ADD, [98, 112], [62, 74]], [SPINE, [0, 12], [50, 62]], [SOLE, [16, 58]]],
  },
  course: {
    pose: stride(RUN, { mid: 4, swing: 36, elbow: 92, bend: 14 }, { turn: 7, lean: 9, list: 3 }), seconds: 1.25, flights: [[0.36, 0.5], [0.86, 1]], height: 0.045, loop: true,
    phases: { reception: 0.1, poussee: 0.3, suspension: 0.43, retour: 0.72 },
    shots: { poussee: ['right pied', 0.75, 0.7], retour: ['right jambe', 1, -0.3] },
    active: [[CALF, [86, 128]], [VASTI, [88, 120]], [RECTUS, [90, 116], [40, 62]], [HAMS, [74, 122]], [MAX, [88, 122]], [ABDUCT, [92, 124]], [FLEX, [34, 70]], [SHIN, [44, 104]], [ADD, [94, 116], [40, 56]], [SPINE, [92, 114], [42, 64]], [SOLE, [2, 34]]],
  },
  saut: {
    pose: jump, seconds: 4.4, flights: [[0.46, 0.66]], height: 0.3, loop: false, still: true,
    phases: { elan: 0.33, impulsion: 0.43, vol: 0.56, arrivee: 0.78 },
    active: [[VASTI, [14, 46], [66, 92]], [RECTUS, [20, 46], [66, 88]], [MAX, [16, 46], [67, 90]], [HAMS, [18, 44], [66, 86]], [CALF, [30, 47], [62, 88]], [SPINE, [12, 44], [66, 88]], [SHIN, [10, 28], [50, 66]], [ABDUCT, [66, 84]], [SOLE, [34, 46], [66, 82]]],
  },
};

// Activite d'un muscle, de 0 a 1. Le cote gauche suit avec un demi-cycle de decalage ; le dos agit des deux cotes.
export function activity(id, en, t) {
  const { active, loop } = GAITS[id], rule = active.find(([re]) => re.test(en));
  if (!rule) return 0;
  const x = ((loop && /\bleft\b/.test(en) ? t + 0.5 : t) % 1) * 100, soft = 5;
  let most = 0;
  for (const [from, to] of rule.slice(1)) for (const at of loop ? [x, x + 100] : [x]) {
    const rise = Math.min(1, Math.max(0, (at - from) / soft + 0.5)), fall = Math.min(1, Math.max(0, (to - at) / soft + 0.5));
    most = Math.max(most, rise * fall);
  }
  return most;
}
export const isActor = (id, en) => GAITS[id].active.some(([re]) => re.test(en));

// Lignes de la frise : jambe droite (ou celle que la ligne nomme), fenetres ramenees entre 0 et 100.
const LABELS = new Map([[CALF, 'Mollet'], [SHIN, 'Releveurs du pied'], [VASTI, 'Quadriceps (vastes)'], [RECTUS, 'Droit fémoral'], [HAMS, 'Ischio-jambiers'], [MAX, 'Grand fessier'], [ABDUCT, 'Moyen, petit fessier'], [FLEX, 'Ilio-psoas'], [ADD, 'Adducteurs'], [SPINE, 'Muscles du dos'], [SOLE, 'Plante du pied']]);
const named = re => { for (const [base, label] of LABELS) { if (base === re) return label; if (re.source.endsWith(`(?:${base.source})`)) return `${label} ${/right/.test(re.source.slice(0, 20)) ? 'D' : 'G'}`; } return ''; };
export const ROWS = Object.fromEntries(Object.entries(GAITS).map(([id, { active, loop }]) => [id, active.map(([re, ...spans]) => ({
  label: named(re),
  spans: spans.flatMap(([a, b]) => (!loop || b <= 100 ? [[a, Math.min(100, b)]] : a >= 100 ? [[a - 100, b - 100]] : [[a, 100], [0, b - 100]])),
}))]));
