// Ce qu'un rayon traverse : a partir des distances d'impact sur chaque piece, des intervalles ordonnes.
// Sans dependance : se teste hors navigateur.

// hits : [{ part, distance, entering }] dans un ordre quelconque ; entering dit si le rayon penetre dans la piece.
// Rend [{ part, from, to }], profondeurs comptees depuis le premier impact ; to vaut null quand une face d'entree
// ou de sortie manque (surface ouverte dans le modele).
export function intervals(hits, same = 0.0004) {
  if (!hits.length) return [];
  const byPart = new Map();
  for (const hit of hits) (byPart.get(hit.part) || byPart.set(hit.part, []).get(hit.part)).push(hit);
  const first = Math.min(...hits.map(h => h.distance)), out = [];
  for (const [part, list] of byPart) {
    list.sort((a, b) => a.distance - b.distance);
    let open = null;
    for (let k = 0; k < list.length; k++) {
      const { distance, entering } = list[k];
      // Une arete partagee donne deux fois le meme impact.
      if (k && entering === list[k - 1].entering && distance - list[k - 1].distance <= same) continue;
      if (entering) {
        if (open !== null) out.push({ part, from: open - first, to: null });
        open = distance;
      } else {
        out.push({ part, from: (open ?? distance) - first, to: open === null ? null : distance - first });
        open = null;
      }
    }
    if (open !== null) out.push({ part, from: open - first, to: null });
  }
  return out.sort((a, b) => a.from - b.from || (a.to ?? a.from) - (b.to ?? b.from));
}

// La peau de la source comporte des replis internes : seules comptent la traversee d'entree et celle de sortie.
export function outerOnly(list, part) {
  const own = list.filter(i => i.part === part);
  return list.filter(i => i.part !== part || i === own[0] || (i === own.at(-1) && i.to !== null && i.to - i.from < 0.03));
}
