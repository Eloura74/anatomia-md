// Ou poser le modele dans la piece. On ne deplace pas le modele : on deplace l'observateur (et ses mains)
// autour de lui, ce qui laisse intactes la selection, la coupe et la physiologie.

const spin = ([x, y, z], yaw) => [x * Math.cos(yaw) + z * Math.sin(yaw), y, z * Math.cos(yaw) - x * Math.sin(yaw)];

// anchor : point de la piece (en metres) ou doit apparaitre pivot (point du modele).
// size : metres reels pour une unite du modele (1 = grandeur nature pour le corps).
export function rigFor({ anchor, pivot, size, yaw = 0 }) {
  const scale = 1 / size;
  const turned = spin(anchor.map(v => v * scale), yaw);
  return { position: pivot.map((v, i) => v - turned[i]), yaw, scale };
}

// Ou apparait, dans la piece, un point du modele (l'operation inverse).
export function inRoom(point, rig) {
  return spin(point.map((v, i) => v - rig.position[i]), -rig.yaw).map(v => v / rig.scale);
}

// Placements de depart. box : { min: [x, y, z], max: [x, y, z] } du modele affiche.
export function startPose(kind, ar, box) {
  const centre = box.min.map((v, i) => (v + box.max[i]) / 2);
  const largest = Math.max(...box.max.map((v, i) => v - box.min[i]));
  if (kind === 'organ') return { anchor: [0, 1.2, -0.7], pivot: centre, size: 0.4 / largest, yaw: 0 };
  const feet = [centre[0], box.min[1], centre[2]];
  // En realite augmentee, une maquette de 60 cm tient dans le champ d'un telephone.
  return ar
    ? { anchor: [0, 0.75, -0.9], pivot: feet, size: 0.6 / (box.max[1] - box.min[1]), yaw: 0 }
    : { anchor: [0, 0, -1.4], pivot: feet, size: 1, yaw: 0 };
}

export const clampSize = (size, start) => Math.min(start * 8, Math.max(start / 8, size));
