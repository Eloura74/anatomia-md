// Intersection d'un maillage indexe avec un plan d'axe : contours fermes (ou ouverts si le maillage l'est).
// Sans dependance : se teste hors navigateur.

// position : [x,y,z, ...] ; index : triangles ; axis : 0 x, 1 y, 2 z. u et v : les deux autres axes.
export function section(position, index, axis, value, u, v) {
  const count = position.length / 3;
  const points = new Map(), links = new Map();

  // Point ou l'arete a-b traverse le plan, partage entre les triangles voisins.
  const cross = (a, b) => {
    const key = a < b ? a * count + b : b * count + a;
    if (!points.has(key)) {
      const da = position[a * 3 + axis] - value, db = position[b * 3 + axis] - value, t = da / (da - db);
      points.set(key, [
        position[a * 3 + u] + t * (position[b * 3 + u] - position[a * 3 + u]),
        position[a * 3 + v] + t * (position[b * 3 + v] - position[a * 3 + v]),
      ]);
      links.set(key, []);
    }
    return key;
  };

  for (let k = 0; k < index.length; k += 3) {
    const a = index[k], b = index[k + 1], c = index[k + 2];
    const sa = position[a * 3 + axis] >= value, sb = position[b * 3 + axis] >= value, sc = position[c * 3 + axis] >= value;
    if (sa === sb && sb === sc) continue;
    // Le sommet seul de son cote porte les deux aretes traversees.
    const [lone, x, y] = sa === sb ? [c, a, b] : sa === sc ? [b, c, a] : [a, b, c];
    const first = cross(lone, x), second = cross(lone, y);
    links.get(first).push(second);
    links.get(second).push(first);
  }

  const loops = [], done = new Set();
  const walk = start => {
    const loop = [];
    let key = start;
    while (key !== undefined && !done.has(key)) {
      done.add(key);
      loop.push(points.get(key));
      key = links.get(key).find(next => !done.has(next));
    }
    if (loop.length > 2) loops.push(loop);
  };
  // Les contours ouverts d'abord, depuis une extremite : ils restent d'un seul tenant.
  for (const [key, next] of links) if (next.length === 1 && !done.has(key)) walk(key);
  for (const key of links.keys()) if (!done.has(key)) walk(key);
  return loops;
}

export function area(loop) {
  let sum = 0;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) sum += loop[j][0] * loop[i][1] - loop[i][0] * loop[j][1];
  return Math.abs(sum) / 2;
}
