// Cas cliniques, suite : embolie pulmonaire, hernie discale, ligament croise anterieur, arthrose. Memes regles que cases.js :
// une scene est une fonction du temps T, les objets dessines ne sont pas anatomiques, les pieces du modele sont rendues intactes.
import * as THREE from 'three';
import { centreTree } from '../../engine/flow.js';
import { V, C, clamp, smooth, mix, track, nearest, topOf, bottomOf, boxOf, beatAt, random, solid, steel, lump, hose, Patch, Warp, q, rgba, along, curveOf } from './kit.js';

const VIOLET = C('#6a35e8'), WORN = C('#c8573a'), RED = C('#c0101c');
const mid = item => item.box.getCenter(V());

// ---- Genou de l'atelier (cote droit) : tout ce qui est sous l'articulation bouge ensemble, les ligaments suivent entre les deux os.
// Reperes releves sur ce genou, recales sur le centre du cartilage : l'atelier recentre ses pieces.
const HOME = V(-0.137, -0.4035, -0.015);
const rightKnee = p => /\(right\)|^right |of right/.test(p.en) && !/rectus femoris|tendon of quadriceps/.test(p.en);
function knee({ find, add, dispose }) {
  const away = find(p => !rightKnee(p)).filter(item => item.mesh.visible);
  for (const item of away) item.mesh.visible = false;
  dispose(() => { for (const item of away) item.mesh.visible = true; });
  const get = re => find(p => rightKnee(p) && re.test(p.en)), [tibia] = get(/^tibia/), shank = get(/^(tibia|fibula|meniscus)/), [acl] = get(/^anterior cruciate ligament/);
  const bands = get(/cruciate ligament|collateral|collaterial|anterolateral|patellar ligament/), [cartilage] = get(/^articular cartilage/);
  const offset = mid(cartilage).sub(HOME), here = (x, y, z) => V(x, y, z).add(offset), KNEE = { at: here(-0.137, -0.424, -0.015), axis: here(-0.137, -0.402, -0.026) };
  // Part du mouvement du tibia que suit chaque point : 0 cote femur, 1 cote tibia.
  const share = (v, item) => {
    if (!bands.includes(item)) return 1;
    const { min, max } = item.box, t = clamp((max.y - v.y) / (max.y - min.y));
    if (item === acl) return smooth(clamp((v.z - min.z) / (max.z - min.z)) * 0.5 + t * 0.5);
    return smooth(t);
  };
  const warp = new Warp([...shank, ...bands], (v, item) => ({ w: share(v, item), item }));
  dispose(() => warp.restore());
  const turn = new THREE.Quaternion(), full = new THREE.Quaternion(), still = new THREE.Quaternion(), e = new THREE.Euler();
  // pose : glissement (m), flexion, rotation et bascule (radians) du tibia ; after : retouche propre au cas.
  const move = (pose, after) => {
    full.setFromEuler(e.set(-pose.flex, pose.twist, pose.lean, 'XYZ'));
    return (v, d) => { if (d.w > 0) { turn.slerpQuaternions(still, full, d.w); v.sub(KNEE.axis).applyQuaternion(turn).add(KNEE.axis); v.z += pose.slide * d.w; v.y += (pose.rise || 0) * d.w; } after?.(v, d); };
  };
  return { warp, move, tibia, shank, acl, bands, cartilage, get, add, here, box: new THREE.Box3().setFromCenterAndSize(KNEE.at.clone().add(V(0, 0, 0)), V(0.12, 0.17, 0.11)) };
}

export const MORE = {
  // T : 0 retour veineux, 1 thrombose, 2 migration, 3 coeur droit, 4 obstruction, 5 retentissement, 6 traitement.
  embolie({ find, add, dispose }) {
    const one = re => find(p => re.test(p.en))[0], leg = one(/^right external iliac vein$/), common = one(/^right common iliac vein$/), cavas = find(p => /^inferior vena cava/.test(p.en)).sort((a, b) => a.box.min.y - b.box.min.y);
    const tricuspid = one(/^tricuspid valve$/), valve = one(/^pulmonary valve$/), trunk = one(/^pulmonary (trunk|artery)$/), branch = one(/^right pulmonary artery$/) || trunk, heart = find(p => p.cat === 9 || /^(tri|mi)cuspid valve$|^mitral valve$|^pulmonary valve$/.test(p.en)), lungs = find(p => p.cat === 11);
    const start = [...(leg ? along(leg, bottomOf(leg), 14) : []), ...along(common, bottomOf(common), 10), ...cavas.flatMap(c => along(c, bottomOf(c), 14))];
    const right = mid(tricuspid), exit = mid(valve), dip = right.clone().lerp(exit, 0.45).add(V(0.004, -0.02, 0.008));
    // Branche droite : des noeuds de l'arbre reel, de la valve jusqu'a une division.
    const tree = centreTree(branch.mesh.geometry.attributes.position.array, branch.mesh.geometry.index.array, exit), root = tree.filter(n => n.parent < 0).reduce((a, b) => (b.weight > a.weight ? b : a));
    // Une branche de taille moyenne : environ le tiers de ce que dessert l'artere droite.
    const side = tree.filter(n => n.at.x < -0.02), heavy = Math.max(...side.map(n => n.weight)), stop = side.reduce((a, b) => (Math.abs(b.weight - heavy * 0.35) < Math.abs(a.weight - heavy * 0.35) ? b : a)), way = [];
    for (let n = stop; n; n = tree[n.parent]) way.unshift(n.at);
    const curve = curveOf([...start, right.clone().add(V(-0.012, 0.012, -0.006)), right, dip, exit, ...(way.length ? way : [root.at, stop.at])]), total = curve.getLength();
    const reach = p => { let best = 0, gap = Infinity; for (let i = 0; i <= 300; i++) { const d = curve.getPointAt(i / 300).distanceTo(p); if (d < gap) { gap = d; best = i / 300; } } return best; };
    const born = (leg ? 0.45 : 0.3) * reach(leg ? topOf(leg) : topOf(common)), atrium = reach(right), out = reach(exit);
    const clot = add(lump('#8a0d14', 0.0052, 0.4)), tail = add(lump('#6d0a12', 0.0038, 0.4));
    // Territoire approche : plus pres de l'arbre en aval du caillot que du reste des arteres pulmonaires.
    const below = new Set(); const walk = n => { below.add(n); for (const c of n.children) walk(tree[c]); }; walk(stop);
    const down = tree.filter(n => below.has(n)).map(n => n.at), rest = tree.filter(n => !below.has(n)).map(n => n.at);
    const info = v => { if (v.x > 0) return null; const near = nearest(down, v), w = down.length > 3 ? smooth((nearest(rest, v) - near) / 0.014 + 0.3) : smooth((0.075 - near) / 0.03); return w > 0.03 ? { w, s: clamp(near / 0.07) } : null; };
    const patches = lungs.filter(i => i.box.min.x < 0).map(item => { const patch = new Patch(item, info, { edge: 0.012, glow: 0.3 }); add(patch.mesh); return patch; });
    const box = boxOf(heart), centre = box.getCenter(V()), bulge = right.clone().lerp(exit, 0.5), beatWarp = new Warp(heart, v => ({ r: smooth((0.05 - v.distanceTo(bulge)) / 0.035) }));
    dispose(() => beatWarp.restore());
    const place = T => track(T, [[1, born], [2.05, born], [2.95, atrium * 0.97], [3.15, atrium], [3.6, mix(atrium, out, 0.5)], [3.98, out], [4.35, 1]]);
    let now = 0;
    return {
      update(T, clock) {
        now = T;
        const grow = track(T, [[1.02, 0], [1.9, 1], [6.1, 1], [6.92, 0.12]]), t = place(T);
        clot.visible = tail.visible = grow > 0.02;
        curve.getPointAt(clamp(t), clot.position); curve.getPointAt(clamp(t - 0.007 / total * 1.4), tail.position);
        clot.scale.setScalar(Math.max(0.01, grow)); tail.scale.copy(clot.scale); clot.rotation.set(t * 40, t * 26, 0); tail.rotation.copy(clot.rotation);
        const strain = track(T, [[4.6, 0], [5.6, 1], [6.3, 1], [6.95, 0.15]]), beat = beatAt(clock * mix(1, 1.45, strain)), key = `${q(beat)}/${q(strain)}`;
        beatWarp.set(key, (v, d) => { v.sub(centre).multiplyScalar(1 - 0.07 * beat * (1 - 0.6 * strain * d.r)).add(centre); if (strain && d.r) v.addScaledVector(v.clone().sub(bulge).normalize(), 0.006 * strain * d.r); });
        const dry = track(T, [[4.3, 0], [4.95, 1.2], [6.25, 1.2], [6.95, 0]]);
        for (const patch of patches) patch.set(`${q(dry)}`, d => rgba(VIOLET, 0.42 * d.w * smooth((dry - d.s) / 0.2)));
      },
      gate: (item, v) => {
        const shut = track(now, [[4.2, 0], [4.45, 1], [6.3, 1], [6.9, 0]]);
        if (item === branch && down.some(p => p.distanceTo(v) < 0.004)) return 1 - shut;
        if (item === leg) return 1 - 0.6 * track(now, [[1.1, 0], [1.9, 1], [2.1, 1], [2.3, 0]]);
        return 1;
      },
      notes: [{ from: 0.2, to: 1, text: 'Veine cave inférieure', at: mid(cavas.at(-1)) }, { from: 1.2, to: 2.05, text: 'Caillot dans la veine', at: () => clot.position }, { from: 2.1, to: 2.95, text: 'Le caillot remonte', at: () => clot.position }, { from: 3.05, to: 3.5, text: 'Valve tricuspide', at: right }, { from: 3.55, to: 3.98, text: 'Valve pulmonaire', at: exit }, { from: 4.3, to: 5, text: 'Artère pulmonaire bouchée', at: () => clot.position }, { from: 5.1, to: 5.95, text: 'Ventricule droit forcé', at: bulge }],
      poses: { veins: { box: new THREE.Box3().setFromPoints([...start, exit]).expandByScalar(0.03), view: [-0.35, 0.05, 1] }, leg: { at: curve.getPointAt(born), radius: 0.04, view: [-0.4, 0.1, 1] }, heart: { box, view: [-0.15, 0.08, 1] }, lung: { at: stop.at, radius: 0.045, view: [-0.35, 0.1, 1] }, chest: { box: boxOf(lungs), view: [-0.2, 0.05, 1] } },
      camera: [[0, 'veins'], [0.9, 'veins'], [1.2, 'leg'], [2.05, 'leg'], [2.4, 'veins'], [2.75, 'veins'], [3.1, 'heart'], [3.9, 'heart'], [4.3, 'lung'], [4.6, 'lung'], [4.95, 'chest'], [5.15, 'chest'], [5.4, 'heart'], [5.95, 'heart'], [6.3, 'chest']],
    };
  },

  // T : 0 sain, 1 charge, 2 fissure, 3 hernie, 4 conflit, 5 evolution, 6 prise en charge.
  hernie({ find, add, dispose }) {
    const one = en => find(p => p.en === en)[0], disc = one('intervertebral disk of fourth lumbar vertebra'), l4 = one('fourth lumbar vertebra'), l5 = one('fifth lumbar vertebra'), above = find(p => /^(first|second|third|fourth) lumbar vertebra$|^intervertebral disk of (first|second|third) lumbar vertebra$/.test(p.en));
    const centre = mid(disc), pts = []; { const p = disc.mesh.geometry.attributes.position; for (let i = 0; i < p.count; i++) pts.push(V().fromBufferAttribute(p, i)); }
    const aim = V(-0.55, 0, -1).normalize(), exit = pts.reduce((a, b) => (b.clone().sub(centre).dot(aim) > a.clone().sub(centre).dot(aim) ? b : a)).clone(); exit.y = centre.y;
    const base = disc.box.min.y, high = disc.box.max.y - base, warp = new Warp([disc], v => ({ g: Math.exp(-((v.distanceTo(exit) / 0.0085) ** 2)), r: v.clone().sub(centre).setY(0) })), stack = new Warp(above, v => ({ h: clamp((v.y - centre.y) / 0.16) }));
    dispose(() => { warp.restore(); stack.restore(); });
    const core = add(lump('#6fd0e8', 0.0098, 0.12)), bud = add(lump('#6fd0e8', 0.0052, 0.3)); core.scale.set(1.25, 0.42, 1);
    for (const m of [core, bud]) { Object.assign(m.material, { transparent: true, opacity: 0.94, emissiveIntensity: 0.12, side: THREE.DoubleSide }); m.material.color.set('#3fa9cc'); }
    const crack = hose([centre.clone().lerp(exit, 0.45), centre.clone().lerp(exit, 0.7).add(V(0.001, 0.0008, 0)), exit.clone().addScaledVector(aim, 0.0005)], 0.0007); crack.mesh.material.color.set('#ff5a3a'); crack.mesh.material.emissive.set('#ff5a3a'); add(crack.mesh);
    // La racine nerveuse manque dans le modele : son passage est figure en pointille, pas dessine comme un nerf.
    const root = curveOf([exit.clone().add(V(0.004, 0.03, -0.009)), exit.clone().add(V(0.0015, 0.012, -0.0065)), exit.clone().addScaledVector(aim, 0.0055).add(V(0, -0.002, 0)), exit.clone().add(V(-0.008, -0.022, 0.0)), exit.clone().add(V(-0.018, -0.04, 0.012))]);
    const dots = add(new THREE.InstancedMesh(new THREE.SphereGeometry(0.0011, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe0a0', transparent: true }), 26)), m = new THREE.Matrix4(), v = V(), near = C('#ff4630'), calmDot = C('#ffe0a0'), tint = C();
    dots.renderOrder = 6; dots.frustumCulled = false;
    return {
      update(T, clock) {
        const load = track(T, [[0.9, 0], [1.4, 1], [1.7, 0.35], [2, 1], [3, 1], [4, 0.6], [5, 0.3]]) + 0.12 * Math.sin(clock * 1.5) * (T < 1 ? 1 : 0.3), out = track(T, [[2.4, 0], [3.05, 0.25], [3.85, 1], [5.1, 1], [5.95, 0.4], [6.2, 0.4], [6.7, 0.05]]), sink = 0.12 * clamp(load) + 0.1 * track(T, [[3, 0], [4, 1]]);
        warp.set(`${q(load)}/${q(out)}`, (p, d) => { p.y = base + (p.y - base) * (1 - sink); p.addScaledVector(d.r, 0.05 * clamp(load) * (1 - out * 0.5)); p.addScaledVector(aim, 0.0072 * out * d.g); });
        stack.set(`${q(load)}`, (p, d) => { p.y -= high * sink; p.z += 0.012 * clamp(load) * d.h ** 1.4; });
        const shift = track(T, [[2, 0], [3.2, 0.5], [3.9, 0.62], [5.2, 0.62], [6, 0.5]]), left = 1 - 0.32 * out;
        core.position.copy(centre).lerp(exit, shift * 0.55); core.position.y -= high * sink * 0.5; core.scale.set(1.25 * left * (1 + 0.1 * load), 0.42 * (1 - 0.16 * load), left);
        bud.visible = out > 0.02; bud.position.copy(exit).addScaledVector(aim, -0.002 + 0.0045 * out); bud.scale.set(0.8 * out + 0.01, 0.62 * out + 0.01, 0.85 * out + 0.01);
        crack.show(track(T, [[2.1, 0], [2.8, 1]])); if (T > 6.6) crack.show(0);
        const hurt = track(T, [[3.7, 0], [4.15, 1], [5.2, 1], [5.95, 0.25], [6.6, 0]]), pulse = 0.6 + 0.4 * Math.sin(clock * 4.5);
        dots.material.opacity = track(T, [[2.9, 0.15], [3.6, 0.9]]);
        for (let i = 0; i < 26; i++) { const s = i / 25; root.getPointAt(s, v); const touch = Math.exp(-(((s - 0.5) / 0.16) ** 2)); v.addScaledVector(aim, 0.0035 * out * touch); dots.setMatrixAt(i, m.makeScale(1, 1, 1).setPosition(v)); dots.setColorAt(i, tint.copy(calmDot).lerp(near, hurt * clamp(touch + (s > 0.45 ? 0.65 * pulse : 0)))); }
        dots.instanceMatrix.needsUpdate = dots.instanceColor.needsUpdate = true;
      },
      cut: { normal: V(0, -1, 0), point: centre.clone().add(V(0, -high * 0.14, 0)) },
      notes: [{ from: 0.2, to: 0.98, text: 'Disque entre L4 et L5', at: centre.clone().add(V(-0.018, 0, 0.012)) }, { from: 1.2, to: 2, text: 'Noyau comprimé', at: () => core.position }, { from: 2.3, to: 3, text: 'Fissure de l’anneau', at: centre.clone().lerp(exit, 0.8) }, { from: 3.4, to: 4, text: 'Hernie', at: () => bud.position }, { from: 4.1, to: 5, text: 'Passage de la racine (figuré : absente du modèle)', at: root.getPointAt(0.5) }],
      poses: { spine: { box: boxOf([l4, l5, ...above]), view: [-0.9, 0.12, 0.35] }, disc: { box: boxOf([l4, l5]), view: [-1, 0.16, 0.1] }, back: { at: exit, radius: 0.034, view: [-0.75, 0.22, -0.8] }, cut: { at: centre, radius: 0.04, view: [-0.12, 1, -0.28] } },
      camera: [[0, 'spine'], [0.85, 'spine'], [1.25, 'disc'], [2, 'disc'], [2.5, 'back'], [5.2, 'back'], [5.7, 'disc'], [6.2, 'back'], [6.9, 'spine']],
    };
  },

  // T : 0 sain, 1 role, 2 torsion, 3 rupture, 4 instabilite, 5 reconstruction, 6 genou stabilise.
  ligament(tools) {
    const k = knee(tools), { add } = tools, { min, max } = k.acl.box, femurEnd = V(mix(min.x, max.x, 0.2), max.y, min.z + 0.003), tibiaEnd = V(mix(min.x, max.x, 0.75), min.y, max.z - 0.004), tibiaNow = tibiaEnd.clone(), axisAt = t => femurEnd.clone().lerp(tibiaEnd, t);
    const strand = new Patch(k.acl, v => ({ w: 1 }), { edge: 0.004, lift: 2e-4, glow: 0.35 }); add(strand.mesh);
    const flash = add(lump('#ffb090', 0.006, 0, 2)); Object.assign(flash.material, { transparent: true, emissiveIntensity: 1.4 });
    const rand = random(17), drops = add(new THREE.InstancedMesh(new THREE.SphereGeometry(0.0013, 8, 6), solid('#c0101c', 0.4), 60)), seeds = Array.from({ length: 60 }, () => ({ d: V(rand() - 0.5, rand() - 0.4, rand() - 0.5), late: rand() })), m = new THREE.Matrix4(), still = new THREE.Quaternion(), v = V();
    drops.renderOrder = 6; drops.frustumCulled = false;
    tools.dispose(() => { k.acl.mesh.visible = true; });
    const graft = hose([axisAt(-0.55).add(V(-0.004, 0.012, 0)), axisAt(0), axisAt(1), axisAt(1).add(V(0.006, -0.03, 0.012))], 0.0034); graft.mesh.material.color.set('#e9dcc0'); graft.mesh.material.emissive.set('#e9dcc0'); add(graft.mesh);
    const tone = C('#ff5a2a');
    return {
      update(T, clock) {
        const sway = Math.sin(clock * 1.9), drawer = T < 1 ? 0 : T < 2 ? 0.0022 * (0.5 + 0.5 * sway) : 0, twist = track(T, [[2.05, 0], [2.92, 1], [3.05, 1.15], [3.5, 0.15], [4, 0]]), torn = track(T, [[3.0, 0], [3.1, 1]]), loose = track(T, [[4, 0], [4.25, 1], [4.85, 1], [5, 0]]);
        const pose = { flex: 0.06 + 0.22 * track(T, [[1.8, 0], [2.6, 1], [3.6, 0.6], [4.1, 0.9], [5.1, 0.9], [6.2, 0.2]]) + (T < 1 || T > 6 ? 0.16 * (0.5 - 0.5 * Math.cos(clock * 1.1)) : 0), twist: 0.2 * twist, lean: -0.1 * twist, slide: drawer + 0.004 * twist + 0.0095 * loose * (0.5 + 0.5 * sway) };
        const gap = torn, move = k.move(pose, (p, d) => {
          if (d.item !== k.acl || !gap) return;
          // Les deux moignons se retractent ; entre eux, la surface est ramenee a un fil invisible.
          const t = clamp(d.w), axis = axisAt(t), pinch = smooth((0.2 - Math.abs(t - 0.5)) / 0.12) * gap;
          p.lerp(axis.lerp(t < 0.5 ? femurEnd : tibiaNow, 0.35 * gap), pinch * 0.985);
          p.y -= 0.004 * gap * smooth(1 - Math.abs(t - 0.5) / 0.3) * (t < 0.5 ? 1 : 0.6);
        });
        tibiaNow.copy(tibiaEnd); k.move(pose)(tibiaNow, { w: 1 });
        const key = `${q(pose.flex, 400)}/${q(pose.twist, 400)}/${q(pose.slide, 40000)}/${q(gap)}/${q(track(T, [[5, 0], [5.4, 1]]))}`;
        k.warp.set(key, move);
        const tension = T < 1 ? 0 : T < 2 ? 0.35 + 0.35 * sway : track(T, [[2, 0.35], [2.95, 1], [3.05, 0.6], [4.8, 0.5], [5.2, 0]]), gone = track(T, [[5.05, 0], [5.4, 1]]);
        k.acl.mesh.visible = gone < 0.5;
        strand.set(`${key}/${q(tension)}`, () => rgba(tone, clamp(tension) * 0.75 * (1 - gone)), null, (p, d) => { const it = { w: clamp(smooth(clamp((p.z - min.z) / (max.z - min.z)) * 0.5 + clamp((max.y - p.y) / (max.y - min.y)) * 0.5)), item: k.acl }; move(p, it); });
        const pop = T > 2.98 && T < 3.35 ? 1 - (T - 2.98) / 0.37 : 0; flash.visible = pop > 0; flash.position.copy(axisAt(0.5)); flash.scale.setScalar(1 + (1 - pop) * 2.4); flash.material.opacity = pop * 0.75;
        const blood = track(T, [[3.1, 0], [3.9, 1], [4.9, 1], [5.3, 0]]); drops.visible = blood > 0.01;
        seeds.forEach((s, i) => { const f = clamp((T - 3.05 - s.late * 0.5) / 0.6); v.copy(axisAt(0.5)).addScaledVector(s.d, 0.045 * smooth(f)); drops.setMatrixAt(i, m.compose(v, still, V(1, 1, 1).multiplyScalar(Math.max(1e-3, blood * smooth(f * 4))))); }); drops.instanceMatrix.needsUpdate = true;
        graft.show(track(T, [[5.15, 0], [5.9, 1]]));
      },
      notes: [{ from: 0.2, to: 1, text: 'Ligament croisé antérieur', at: axisAt(0.5) }, { from: 1.1, to: 2, text: 'Il retient le tibia', at: tibiaEnd }, { from: 2.2, to: 3, text: 'Pied fixe, genou qui tourne', at: k.here(-0.15, -0.47, 0) }, { from: 3.1, to: 4, text: 'Fibres rompues', at: axisAt(0.5) }, { from: 4.15, to: 5, text: 'Le tibia avance trop', at: tibiaEnd }, { from: 5.4, to: 6.6, text: 'Greffe (dessinée)', at: axisAt(0.5) }],
      poses: { knee: { box: k.box, view: [0.55, 0.12, 1] }, acl: { at: axisAt(0.5), radius: 0.036, view: [0.35, 0.1, 1] }, side: { box: k.box, view: [1, 0.08, 0.35] } },
      camera: [[0, 'knee'], [0.7, 'knee'], [1.1, 'side'], [1.95, 'side'], [2.3, 'knee'], [2.8, 'acl'], [3.7, 'acl'], [4.1, 'side'], [4.95, 'side'], [5.3, 'acl'], [6.1, 'acl'], [6.6, 'knee']],
    };
  },

  // T : 0 sain, 1 glissement, 2 usure, 3 pincement, 4 osteophytes, 5 retentissement, 6 prise en charge.
  arthrose(tools) {
    const k = knee(tools), { add } = tools, worst = k.here(-0.115, -0.424, -0.014), y0 = worst.y, middle = mid(k.cartilage).add(V(0, 0.012, 0));
    // Compartiment medial, le plus charge ici : l'usure y est montree d'abord.
    const load = v => smooth((0.026 - Math.hypot((v.x - worst.x) * 0.9, v.z - worst.z)) / 0.02) * smooth((y0 + 0.024 - v.y) / 0.014);
    const thin = new Warp([k.cartilage], v => ({ w: load(v), out: v.clone().sub(middle).normalize() })); tools.dispose(() => thin.restore());
    const bare = [k.cartilage, k.tibia].map(item => { const patch = new Patch(item, v => { const w = item === k.tibia ? smooth((0.024 - Math.hypot(v.x - worst.x, v.z - worst.z)) / 0.02) * smooth((v.y - y0 + 0.012) / 0.008) : load(v); return w > 0.02 ? { w } : null; }, { edge: 0.0028, glow: 0.12 }); add(patch.mesh); return { patch, item }; });
    const spurs = [k.here(-0.0935, -0.418, -0.01), k.here(-0.099, -0.413, 0.006), k.here(-0.0985, -0.4335, -0.012), k.here(-0.104, -0.433, 0.004), k.here(-0.098, -0.432, -0.026)].map((at, i) => { const mesh = add(lump('#cdb48a', 0.0036 + (i % 3) * 0.0007, 0.22, 2)); mesh.material.emissiveIntensity = 0.12; return { mesh, at, low: at.y < y0 - 0.001 }; });
    const flakes = Array.from({ length: 16 }, (_, i) => ({ mesh: add(lump('#d8ecf0', 0.0009, 0.4, 1)), a: i * 2.4, r: 0.012 + (i % 5) * 0.003 }));
    return {
      update(T, clock) {
        const wear = track(T, [[1.95, 0], [2.95, 0.55], [3.9, 1]]), close = track(T, [[3, 0], [3.9, 1]]), stiff = track(T, [[4.8, 0], [5.4, 1], [6.1, 1], [6.8, 0.45]]), grow = track(T, [[4.05, 0], [4.95, 1]]);
        const pose = { flex: 0.05 + 0.26 * (0.5 - 0.5 * Math.cos(clock * 1.1)) * (1 - 0.65 * stiff), twist: 0, lean: -0.035 * close, slide: 0, rise: 0.0012 * close };
        const move = k.move(pose), key = `${q(pose.flex, 400)}/${q(close)}`;
        k.warp.set(key, move);
        thin.set(`${q(wear)}`, (v, d) => v.addScaledVector(d.out, -0.0019 * wear * d.w));
        const tone = C();
        for (const { patch, item } of bare) patch.set(`${item === k.tibia ? key : ''}/${q(wear)}`, d => { tone.set('#e8c98a').lerp(WORN, smooth((wear * d.w * 1.25 - 0.45) / 0.5)); return rgba(tone, clamp(wear * 1.5) * smooth(d.w * 1.4) * 0.9); }, d => (item === k.cartilage ? -0.0017 * wear * d.w + 1e-4 : 1e-4), item === k.tibia ? (v => move(v, { w: 1 })) : null);
        for (const s of spurs) { s.mesh.visible = grow > 0.02; s.mesh.position.copy(s.at); if (s.low) move(s.mesh.position, { w: 1 }); s.mesh.scale.set(grow * 1.25, grow * 0.7, grow); }
        for (const f of flakes) { const on = track(T, [[2.3, 0], [2.9, 1], [6, 1], [6.8, 0.3]]); f.mesh.visible = on > 0.02; f.mesh.scale.setScalar(Math.max(0.01, on)); f.mesh.position.copy(worst).add(V(Math.cos(f.a + clock * 0.12) * f.r * 1.4, 0.004 * Math.sin(f.a * 3 + clock * 0.4), Math.sin(f.a + clock * 0.12) * f.r + 0.012)); }
      },
      notes: [{ from: 0.2, to: 1, text: 'Cartilage articulaire', at: k.here(-0.115, -0.42, 0.002) }, { from: 1.1, to: 2, text: 'Ménisque', at: k.here(-0.108, -0.426, 0.003) }, { from: 2.3, to: 3, text: 'Cartilage aminci', at: worst }, { from: 3.2, to: 4, text: 'Interligne pincé', at: worst.clone().add(V(0.014, -0.002, 0.01)) }, { from: 4.3, to: 5, text: 'Ostéophytes (dessinés)', at: spurs[1].at }],
      poses: { knee: { box: k.box, view: [0.35, 0.05, 1] }, medial: { at: worst, radius: 0.032, view: [0.75, 0.02, 1] }, under: { at: worst, radius: 0.036, view: [0.5, -0.55, 0.9] } },
      camera: [[0, 'knee'], [0.9, 'knee'], [1.4, 'medial'], [2, 'medial'], [2.4, 'under'], [2.9, 'under'], [3.3, 'medial'], [4.9, 'medial'], [5.4, 'knee']],
    };
  },

  // Coeur de l'atelier. T : 0 sain, 1 fermeture, 2 cordage rompu, 3 fuite, 4 retentissement, 5 reparation, 6 apres.
  valve({ find, add, dispose }) {
    const one = re => find(p => re.test(p.en))[0], la = one(/^left cardiac atrium$/), lv = one(/^heart left ventricle$/), mitral = one(/^mitral valve$/), aortic = one(/^aortic valve$/), aorta = one(/^ascending aorta$/), ra = one(/^right cardiac atrium$/), rv = one(/^heart right ventricle$/), septum = one(/^interventricular septum$/), pillars = find(p => /papillary muscle of heart (anterolateral|posteromedial)$/.test(p.en)), veins = find(p => /^pulmonary vein/.test(p.en));
    const atrium = mid(la), chamber = mid(lv), axis = chamber.clone().sub(atrium).normalize(), middle = mid(mitral), pts = []; { const p = mitral.mesh.geometry.attributes.position; for (let i = 0; i < p.count; i++) pts.push(V().fromBufferAttribute(p, i)); }
    const depths = pts.map(p => p.clone().sub(middle).dot(axis)), top = Math.min(...depths), long = Math.max(...depths) - top, ring = middle.clone().addScaledVector(axis, top + long * 0.12), wide = Math.max(...pts.map(p => p.clone().sub(ring).addScaledVector(axis, -p.clone().sub(ring).dot(axis)).length()));
    const back = V(0.7, 0.1, -1); back.addScaledVector(axis, -back.dot(axis)).normalize();
    const info = v => { const d = v.clone().sub(ring), depth = d.dot(axis), out = d.addScaledVector(axis, -depth), r = out.length(); return { depth, r, dir: r > 1e-6 ? out.divideScalar(r) : back.clone(), free: smooth(depth / (long * 0.75)), flail: r > 1e-6 ? smooth((out.dot(back) - 0.25) / 0.5) : 0 }; };
    // Un tour de coeur ralenti : remplissage, contraction de l'oreillette, puis du ventricule.
    const PERIOD = 1.7, hump = (u, a, b) => { const t = clamp((u - a) / (b - a)); return Math.sin(Math.PI * t) ** 1.5; }, valveWarp = new Warp([mitral], info);
    dispose(() => valveWarp.restore());
    const leaflet = (v, d, shut, flail) => {
      const bad = flail * d.flail * shut, r = d.r * (1 - 0.9 * shut * d.free * (1 - 0.55 * bad)), depth = d.depth * (1 - 0.45 * shut * d.free) - bad * d.free * long * 0.95;
      return v.copy(ring).addScaledVector(d.dir, r).addScaledVector(axis, depth);
    };
    const walls = [la, lv, ra, rv, septum, ...pillars, mitral, aortic].filter(Boolean), rest = walls.filter(i => i !== mitral), body = new Warp(rest, (v, item) => ({ up: item === la || item === ra ? 1 : 0, left: smooth((v.distanceTo(atrium) < v.distanceTo(chamber) ? 1 : 0)), fix: smooth(v.distanceTo(ring) / 0.03) }));
    dispose(() => body.restore());
    // Cordages : absents du modele, dessines entre les piliers et le bord libre de la valve.
    const tips = pts.map(info).map((d, i) => ({ d, i })).filter(({ d }) => d.free > 0.9), heads = pillars.map(p => mid(p).lerp(ring, 0.25)), cords = [];
    for (let k = 0; k < 12; k++) { const angle = k / 12 * Math.PI * 2, side = V().crossVectors(axis, back), want = back.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle)), tip = tips.reduce((a, b) => (b.d.dir.dot(want) > a.d.dir.dot(want) ? b : a)); const mesh = add(new THREE.Mesh(new THREE.CylinderGeometry(0.00028, 0.00028, 1, 6), solid('#e8dcc4', 0.12))); cords.push({ mesh, d: tip.d, broken: Math.cos(angle) > 0.75, head: null, rest: V().copy(pts[tip.i]) }); }
    for (const c of cords) c.head = heads.reduce((a, b) => (b.distanceTo(c.rest) < a.distanceTo(c.rest) ? b : a));
    const band = add(new THREE.Mesh(new THREE.TorusGeometry(wide * 0.96, 0.0011, 10, 64), steel())); band.position.copy(ring); band.quaternion.setFromUnitVectors(V(0, 0, 1), axis); band.renderOrder = 6;
    // Sang : chaque grain passe de l'oreillette au ventricule, puis vers l'aorte ou, s'il y a fuite, vers l'oreillette.
    const N = 420, rand = random(23), grains = Array.from({ length: N }, () => ({ late: rand(), leak: rand(), j: V(rand() - 0.5, rand() - 0.5, rand() - 0.5) })), blood = add(new THREE.InstancedMesh(new THREE.SphereGeometry(0.0007, 8, 6), solid('#ffffff', 0, { roughness: 0.35 }), N)), m = new THREE.Matrix4(), still = new THREE.Quaternion(), at = V(), tint = C(), red = C('#c40a16'), jet = C('#ff9410'), tip = V(), dir = V(), UP = V(0, 1, 0);
    blood.renderOrder = 6; blood.frustumCulled = false;
    const apex = ring.clone().lerp(chamber, 0.95), exit = mid(aortic), far = topOf(aorta), source = boxOf(veins.length ? veins : [la]).getCenter(V()).lerp(atrium, 0.6), pathIn = curveOf([atrium.clone().lerp(source, 0.3), atrium.clone().lerp(ring, 0.6), ring, ring.clone().lerp(apex, 0.55), apex]), pathOut = curveOf([apex, ring.clone().lerp(exit, 0.4).lerp(apex, 0.35), exit, mid(aorta), far]), pathBack = curveOf([apex, ring.clone().addScaledVector(axis, long * 0.8), ring.clone().addScaledVector(back, wide * 0.35), ring.clone().addScaledVector(axis, -0.012).addScaledVector(back, wide * 0.2), atrium.clone().addScaledVector(axis, -0.008).addScaledVector(back, -wide * 0.4)]);
    const flailAt = T => track(T, [[2.25, 0], [2.6, 1], [5.35, 1], [5.85, 0]]), wideAt = T => track(T, [[4, 0], [4.9, 1], [6, 1], [6.95, 0.45]]);
    return {
      update(T, clock) {
        const u = (clock / PERIOD) % 1, shut = clamp((smooth((u - 0.56) / 0.07) - smooth((u - 0.95) / 0.05))), vent = hump(u, 0.58, 1), atr = hump(u, 0.4, 0.6), flail = flailAt(T), big = wideAt(T);
        valveWarp.set(`${q(shut)}/${q(flail)}`, (v, d) => leaflet(v, d, shut, flail));
        body.set(`${q(vent)}/${q(atr)}/${q(big)}`, (v, d) => { const c = d.left ? atrium : chamber, s = d.up ? 1 - 0.07 * atr + 0.05 * vent * (1 + flail) + 0.17 * big : 1 - 0.11 * vent + 0.09 * big; v.sub(c).multiplyScalar(1 + (s - 1) * d.fix).add(c); });
        for (const c of cords) {
          leaflet(tip, c.d, shut, flail);
          const cut = c.broken ? track(T, [[2.2, 0], [2.32, 1], [5.45, 1], [5.8, 0]]) : 0, end = cut > 0 ? tip.clone().lerp(c.head.clone().add(V(0, -0.002, 0)), 0.62 * cut) : tip, length = end.distanceTo(c.head);
          c.mesh.visible = length > 1e-4; dir.copy(end).sub(c.head).divideScalar(length || 1);
          c.mesh.position.copy(c.head).lerp(end, 0.5); c.mesh.quaternion.setFromUnitVectors(UP, dir); c.mesh.scale.set(1, length, 1);
        }
        const fix = track(T, [[5.05, 0], [5.45, 1]]); band.visible = fix > 0.01; band.scale.setScalar(Math.max(0.01, 1.35 - 0.35 * fix));
        const share = 0.55 * flail;
        grains.forEach((g, i) => {
          const leaks = g.leak < share, fill = smooth((u - 0.03 - g.late * 0.3) / 0.24), out = smooth((u - 0.6 - g.late * 0.14) / 0.24);
          let size = 1, loose = 0.013;
          if (out <= 0) { pathIn.getPointAt(clamp(fill), at); loose = mix(0.013, 0.0145, fill) * (1 - 0.6 * Math.exp(-(((fill - 0.55) / 0.16) ** 2))); size = smooth(u / 0.06); }
          else if (leaks) { pathBack.getPointAt(clamp(out), at); loose = 0.0145 * (1 - 0.86 * Math.exp(-(((out - 0.45) / 0.2) ** 2))); }
          else { pathOut.getPointAt(clamp(out), at); loose = mix(0.0145, 0.006, out); size = 1 - smooth((u - 0.9) / 0.09); }
          if (leaks && u < 0.06) size = 1;
          at.addScaledVector(g.j, loose * 1.5);
          blood.setMatrixAt(i, m.compose(at, still, V(1, 1, 1).multiplyScalar(Math.max(1e-3, size)))); blood.setColorAt(i, tint.copy(leaks && out > 0 ? jet : red));
        });
        blood.instanceMatrix.needsUpdate = blood.instanceColor.needsUpdate = true;
      },
      cut: { normal: V(0, 0, -1), point: ring.clone().add(V(0, 0, 0.004)) },
      notes: [{ from: 0.15, to: 1, text: 'Oreillette gauche', at: atrium }, { from: 0.15, to: 1, text: 'Ventricule gauche', at: chamber }, { from: 1.1, to: 2, text: 'Valve mitrale', at: ring }, { from: 2.3, to: 3, text: 'Cordages rompus (dessinés)', at: () => cords[0].mesh.position }, { from: 3.1, to: 4, text: 'Le sang reflue', at: ring.clone().addScaledVector(axis, -0.011) }, { from: 4.2, to: 5, text: 'Oreillette dilatée', at: atrium }, { from: 5.3, to: 6.4, text: 'Anneau (dessiné)', at: ring }],
      poses: { cut: { box: boxOf([la, lv]), view: [0.1, 0.12, 1] }, heart: { box: boxOf([la, lv, rv]), view: [0.45, 0.15, 1] }, valve: { at: ring, radius: 0.03, view: [0.75, 0.25, 1] }, close: { at: ring, radius: 0.022, view: [0.9, 0.45, 0.8] } },
      camera: [[0, 'heart'], [0.85, 'heart'], [1.2, 'valve'], [1.95, 'valve'], [2.25, 'close'], [2.9, 'close'], [3.2, 'valve'], [3.95, 'valve'], [4.3, 'heart'], [4.9, 'heart'], [5.2, 'close'], [6, 'close'], [6.5, 'heart']],
    };
  },
};
