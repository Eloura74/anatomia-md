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

// Fenetres d'activite [debut, fin] en pourcentage ; une fenetre peut passer par 100.
const CALF = /gastrocnemius$|soleus$|tibialis posterior$/, SHIN = /tibialis anterior$|extensor (hallucis|digitorum) longus$|fibularis tertius$/;
const VASTI = /vastus (lateralis|medialis|intermedius)$/, RECTUS = /rectus femoris$/, HAMS = /semitendinosus$|semimembranosus$|long head of .* biceps femoris$/;
const MAX = /gluteus maximus$/, ABDUCT = /gluteus (medius|minimus)$|tensor fasciae latae$/, FLEX = /psoas major$|iliacus$/, ADD = /adductor (longus|brevis|magnus)$/, SPINE = /longissimus thoracis$|iliocostalis (lumborum|thoracis)$/;
const SOLE = /flexor digitorum brevis$|abductor hallucis$/;
export const GAITS = {
  marche: {
    pose: stride(WALK, { mid: -2, swing: 17, elbow: 20, bend: 8 }, { turn: 5, lean: 3, list: 3 }), seconds: 1.9, flights: [], loop: true,
    phases: { appui: 0.06, portant: 0.22, poussee: 0.53, passage: 0.76, freinage: 0.94 },
    active: [[SHIN, [60, 112]], [VASTI, [92, 122]], [RECTUS, [96, 110], [52, 72]], [HAMS, [86, 110]], [MAX, [96, 112]], [ABDUCT, [97, 146]], [CALF, [14, 61]], [FLEX, [36, 76]], [ADD, [98, 112], [62, 74]], [SPINE, [0, 12], [50, 62]], [SOLE, [16, 58]]],
  },
  course: {
    pose: stride(RUN, { mid: 4, swing: 36, elbow: 92, bend: 14 }, { turn: 7, lean: 9, list: 3 }), seconds: 1.25, flights: [[0.36, 0.5], [0.86, 1]], height: 0.045, loop: true,
    phases: { reception: 0.1, poussee: 0.3, suspension: 0.43, retour: 0.72 },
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
