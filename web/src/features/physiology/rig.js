// Mouvements a plusieurs articulations (epaule, doigts, cou, tronc) : une chaine de segments osseux, chacun tournant
// autour d'un pivot mesure sur le modele. Un muscle suit les segments dont il est le plus proche, avec un passage
// progressif. ILLUSTRATIF : ni ligaments, ni glissement, ni force ; la repartition des angles est simplifiee.
import * as THREE from 'three';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const LEG = /femur|patella|tibia|fibula|calcan|talus|cuboid|cuneiform|navicular|plantar|\bfoot\b|\btoe$|metatarsal|hip bone|^sacrum$|inguinal|sesamoid|coccyx/;
export const ARM = /humerus|radius|ulna$|scaphoid|lunate|triquetral|pisiform|trapezi|trapezoid|capitate|hamate|metacarpal|phalanx of (left|right) (thumb|.* finger)/;
const RIGHT_HAND = /^right (scaphoid|lunate|triquetral|pisiform|trapezium|trapezoid|capitate|hamate)$|right .* metacarpal bone$|phalanx of right (thumb|.* finger)$/;
const mean = list => list.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(list.length);

// Outils de mesure sur les os du modele.
export function measure(viewer, parts) {
  const points = en => {
    const item = viewer.parts[parts.findIndex((p, i) => p.en === en && viewer.parts[i])];
    if (!item) throw new Error(`piece absente : ${en}`);
    const a = item.mesh.geometry.attributes.position.array, out = [];
    for (let i = 0; i < a.length; i += 3) out.push(new THREE.Vector3(a[i], a[i + 1], a[i + 2]));
    return out;
  };
  const centre = en => mean(points(en));
  // Extremite d'un os la plus proche d'un point.
  const end = (en, near, share = 0.1) => {
    const list = points(en).sort((a, b) => a.distanceToSquared(near) - b.distanceToSquared(near));
    return mean(list.slice(0, Math.max(3, Math.round(list.length * share))));
  };
  return { points, centre, end };
}

const vertebra = (n, region) => `${['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'][n]} ${region} vertebra`;

// Chaque chaine renvoie ses segments (parent, pivot, rotations selon la pose) et range chaque os dans un segment (0 : fixe).
export const CHAINS = {
  // Pose : abduction totale. Environ un tiers vient de la scapula, deux tiers de l'epaule (rythme scapulo-humeral).
  epaule({ points, end }) {
    const middle = new THREE.Vector3(0, 1.35, 0.12), away = new THREE.Vector3(-1, 1.4, 0);
    const head = points('right humerus'), top = Math.max(...head.map(p => p.y)), inner = Math.max(...head.filter(p => p.y > top - 0.06).map(p => p.x));
    return {
      segments: [
        { parent: 0, pivot: end('right clavicle', middle, 0.08), turns: ([a]) => [[Z, a * 0.12]] },
        { parent: 1, pivot: end('right clavicle', away, 0.08), turns: ([a]) => [[Z, a * (1 / 3 - 0.12)]] },
        { parent: 2, pivot: mean(head.filter(p => p.y > top - 0.06 && p.x > inner - 0.04)), turns: ([a]) => [[Z, a * 2 / 3]] },
      ],
      assign: part => (part.en === 'right clavicle' ? 1 : part.en === 'right scapula' ? 2 : /^right (humerus|radius|ulna)$/.test(part.en) || RIGHT_HAND.test(part.en) ? 3 : 0),
    };
  },

  // Pose : fermeture de la main, de 0 a 1.
  main({ centre, end }) {
    const fingers = ['index', 'middle', 'ring', 'little'], bones = ['second', 'third', 'fourth', 'fifth'];
    const across = centre('right second metacarpal bone').sub(centre('right fifth metacarpal bone')).normalize();
    const segments = [], place = new Map();
    const add = (en, before, parent, axis, amount) => {
      const pivot = end(en, centre(before)).add(end(before, centre(en))).multiplyScalar(0.5);
      segments.push({ parent, pivot, turns: ([t]) => [[axis, amount * t]] });
      place.set(en, segments.length);
      return segments.length;
    };
    fingers.forEach((finger, f) => {
      const name = level => `${level} phalanx of right ${finger} finger`, palm = `right ${bones[f]} metacarpal bone`;
      const along = centre(name('distal')).sub(centre(palm)).normalize();
      const axis = across.clone().addScaledVector(along, -across.dot(along)).normalize();
      if (new THREE.Vector3().crossVectors(axis, along).z < 0) axis.negate(); // la flexion porte le doigt vers la paume, en avant
      const first = add(name('proximal'), palm, 0, axis, 1.25);
      const second = add(name('middle'), name('proximal'), first, axis, 1.5);
      add(name('distal'), name('middle'), second, axis, 0.85);
    });
    const thumb = level => `${level} phalanx of right thumb`, base = 'right first metacarpal bone';
    const along = centre(thumb('distal')).sub(centre(base)).normalize();
    const inward = centre('right fourth metacarpal bone').sub(centre(base)).normalize().addScaledVector(Z, 0.45).normalize();
    const axis = new THREE.Vector3().crossVectors(along, inward).normalize();
    const root = add(base, 'right trapezium', 0, axis, 0.28);
    const first = add(thumb('proximal'), base, root, axis, 0.5);
    add(thumb('distal'), thumb('proximal'), first, axis, 0.8);
    return { segments, assign: part => place.get(part.en) || 0 };
  },

  // Pose : [flexion, rotation]. La moitie de la flexion a l'articulation du crane et de l'atlas, la moitie de la rotation
  // entre l'atlas et l'axis ; le reste se repartit sur les vertebres suivantes.
  cou({ centre }) {
    const levels = [7, 6, 5, 4, 3].map(n => [vertebra(n, 'cervical'), `intervertebral disk of ${vertebra(n, 'cervical')}`]);
    levels.push(['axis', 'intervertebral disk of axis']);
    const segments = levels.map(([, disk], i) => ({ parent: i, pivot: centre(disk), turns: ([flex, turn]) => [[Y, turn / 12], [X, flex / 12]] }));
    const axis = centre('axis'), atlas = centre('atlas');
    segments.push({ parent: 6, pivot: new THREE.Vector3(axis.x, atlas.y, atlas.z + 0.006), turns: ([, turn]) => [[Y, turn / 2]] });
    segments.push({ parent: 7, pivot: new THREE.Vector3(atlas.x, atlas.y + 0.008, atlas.z), turns: ([flex]) => [[X, flex / 2]] });
    const place = new Map(levels.flatMap(([bone, disk], i) => [[bone, i + 1], [disk, i ? i : 0]]));
    place.set('atlas', 7);
    for (const en of ['hyoid bone', 'thyroid cartilage', 'right intermediate tendon', 'left intermediate tendon']) place.set(en, 4);
    return { segments, assign: (part, item) => place.get(part.en) ?? (item.center.y > 1.445 ? 8 : 0) };
  },

  // Pose : [flexion, inclinaison a droite]. Seule la region lombaire plie ; le thorax reste d'un bloc.
  tronc({ centre }) {
    const levels = [5, 4, 3, 2, 1].map(n => [vertebra(n, 'lumbar'), `intervertebral disk of ${vertebra(n, 'lumbar')}`]);
    const turns = ([flex, lean]) => [[Z, lean / 6], [X, flex / 6]];
    const segments = levels.map(([, disk], i) => ({ parent: i, pivot: centre(disk), turns }));
    segments.push({ parent: 5, pivot: centre('intervertebral disk of twelfth thoracic vertebra'), turns });
    const place = new Map(levels.flatMap(([bone, disk], i) => [[bone, i + 1], [disk, i]]));
    place.set('intervertebral disk of twelfth thoracic vertebra', 5);
    return { segments, assign: part => place.get(part.en) ?? (LEG.test(part.en) ? 0 : 6) };
  },
};

// Part de chaque segment pour chaque point d'un muscle : inverse de la distance, lissee sur la surface.
function bind(rest, index, clouds) {
  const n = rest.length / 3, k = clouds.length;
  let weight = new Float32Array(n * k);
  for (let v = 0; v < n; v++) {
    const x = rest[v * 3], y = rest[v * 3 + 1], z = rest[v * 3 + 2];
    let sum = 0;
    for (let s = 0; s < k; s++) {
      const cloud = clouds[s];
      let best = 1;
      for (let i = 0; i < cloud.length; i += 3) {
        const d = (cloud[i] - x) ** 2 + (cloud[i + 1] - y) ** 2 + (cloud[i + 2] - z) ** 2;
        if (d < best) best = d;
      }
      sum += weight[v * k + s] = 1 / (best * best + 1e-12);
    }
    for (let s = 0; s < k; s++) weight[v * k + s] /= sum;
  }
  for (let pass = 0; pass < 12; pass++) {
    const next = Float32Array.from(weight), count = new Uint16Array(n).fill(1);
    for (let t = 0; t < index.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = index[t + e], b = index[t + (e + 1) % 3];
      for (let s = 0; s < k; s++) { next[a * k + s] += weight[b * k + s]; next[b * k + s] += weight[a * k + s]; }
      count[a]++;
      count[b]++;
    }
    for (let v = 0; v < n; v++) for (let s = 0; s < k; s++) next[v * k + s] /= count[v];
    weight = next;
  }
  return weight;
}

// isMuscle : pieces deformees. Renvoie { near, pose(valeurs), restore() }.
export function createRig(viewer, parts, id, isMuscle) {
  const chain = CHAINS[id](measure(viewer, parts)), count = chain.segments.length + 1;
  const entries = [], samples = Array.from({ length: count }, () => []), moved = new Set();
  viewer.parts.forEach((item, i) => {
    if (!item || (parts[i].layer !== 2 && !isMuscle(parts[i]))) return;
    const { geometry } = item.mesh, muscle = isMuscle(parts[i]), segment = muscle ? -1 : chain.assign(parts[i], item);
    if (segment === 0) { samples[0].push(geometry); return; }
    entries.push({ geometry, rest: geometry.attributes.position.array.slice(), segment });
    moved.add(i);
    if (!muscle) samples[segment].push(geometry);
  });
  // Quelques dizaines de points par os, et seulement les os proches d'un muscle : assez pour la distance, et rapide.
  const reach = new THREE.Box3();
  for (const entry of entries) if (entry.segment < 0) reach.union(entry.geometry.boundingBox);
  reach.expandByScalar(0.02);
  const clouds = samples.map(list => {
    const out = [];
    for (const g of list) {
      if (!reach.intersectsBox(g.boundingBox)) continue;
      const a = g.attributes.position.array, step = Math.max(1, Math.floor(a.length / 3 / 110));
      for (let v = 0; v < a.length / 3; v += step) out.push(a[v * 3], a[v * 3 + 1], a[v * 3 + 2]);
    }
    return Float32Array.from(out);
  });
  for (const entry of entries) if (entry.segment < 0) entry.weight = bind(entry.rest, entry.geometry.index.array, clouds);

  const matrices = Array.from({ length: count }, () => new THREE.Matrix4()), step = new THREE.Matrix4(), p = new THREE.Vector3();
  function place(pose) {
    chain.segments.forEach(({ parent, pivot, turns }, i) => {
      const m = matrices[i + 1].copy(matrices[parent]).multiply(step.makeTranslation(pivot.x, pivot.y, pivot.z));
      for (const [axis, angle] of turns(pose)) m.multiply(step.makeRotationAxis(axis, angle));
      m.multiply(step.makeTranslation(-pivot.x, -pivot.y, -pivot.z));
    });
  }
  const finish = geometry => {
    geometry.attributes.position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    geometry.boundsTree = null; // reconstruit au prochain clic
  };
  return {
    near: i => moved.has(i),
    set(pose) {
      place(pose);
      for (const { geometry, rest, segment, weight } of entries) {
        const out = geometry.attributes.position.array;
        for (let v = 0; v < rest.length; v += 3) {
          if (segment > 0) { p.set(rest[v], rest[v + 1], rest[v + 2]).applyMatrix4(matrices[segment]).toArray(out, v); continue; }
          const x = rest[v], y = rest[v + 1], z = rest[v + 2];
          let ox = 0, oy = 0, oz = 0;
          for (let s = 0; s < count; s++) {
            const w = weight[v / 3 * count + s];
            if (w < 0.002) continue;
            const e = matrices[s].elements;
            ox += w * (e[0] * x + e[4] * y + e[8] * z + e[12]);
            oy += w * (e[1] * x + e[5] * y + e[9] * z + e[13]);
            oz += w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
          }
          out[v] = ox; out[v + 1] = oy; out[v + 2] = oz;
        }
        finish(geometry);
      }
      viewer.invalidate();
    },
    restore() {
      for (const { geometry, rest } of entries) { geometry.attributes.position.array.set(rest); finish(geometry); }
      viewer.invalidate();
    },
  };
}
