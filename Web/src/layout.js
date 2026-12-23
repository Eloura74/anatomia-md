// Vue eclatee : les pieces s'ecartent du centre, puis on desserre celles qui se recouvrent encore
// vues de face, pour obtenir une planche lisible.
import * as THREE from 'three';

export function spread(items, factor) {
  if (!factor || items.length < 2) return;
  const all = new THREE.Box3();
  for (const item of items) all.union(item.box);
  const center = all.getCenter(new THREE.Vector3());
  const nodes = items.map(item => {
    const size = item.box.getSize(new THREE.Vector3());
    const offset = item.center.clone().sub(center);
    return {
      item, x: center.x + offset.x * 2.1, y: center.y + offset.y * 1.7, z: offset.z * 0.5,
      w: size.x * 0.46, h: size.y * 0.46,
    };
  });
  const rounds = nodes.length > 160 ? 40 : 90;
  for (let round = 0; round < rounds; round++) {
    let moved = false;
    for (let a = 0; a < nodes.length; a++) for (let b = a + 1; b < nodes.length; b++) {
      const p = nodes[a], q = nodes[b];
      const dx = q.x - p.x, dy = q.y - p.y;
      const ox = p.w + q.w - Math.abs(dx), oy = p.h + q.h - Math.abs(dy);
      if (ox <= 0 || oy <= 0) continue;
      moved = true;
      // La piece la plus petite cede le plus de place.
      const sp = p.w * p.h, sq = q.w * q.h, share = sq / (sp + sq || 1);
      if (ox < oy) {
        const push = ox * 0.5 * (dx < 0 ? -1 : 1);
        p.x -= push * share; q.x += push * (1 - share);
      } else {
        const push = oy * 0.5 * (dy < 0 ? -1 : 1);
        p.y -= push * share; q.y += push * (1 - share);
      }
    }
    if (!moved) break;
  }
  for (const n of nodes) {
    n.item.goal.set(n.x - n.item.center.x, n.y - n.item.center.y, center.z + n.z - n.item.center.z).multiplyScalar(factor);
  }
}
