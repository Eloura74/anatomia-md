import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAITS, STEP, activity, isActor, stairFoot } from '../../web/src/features/physiology/gait-rules.js';
import { rigid, SEGMENT } from '../../web/src/features/physiology/walker.js';
import { PEOPLE, cardiacOutput, newBlood, reflexAnswer, reflexTimes, sarcomere, stepBlood } from '../../web/src/features/ages/lycee-rules.js';

const DEG = 180 / Math.PI, meta = JSON.parse(readFileSync(new URL('../../public/data/atlas.json', import.meta.url)));

test('marche et course : cycle fermé, jambes décalées d’un demi-cycle, bras opposé à la jambe', () => {
  for (const id of ['marche', 'course']) {
    const { pose } = GAITS[id];
    for (const k of ['hip', 'knee', 'ankle', 'shoulder']) {
      assert.ok(Math.abs(pose(0).right[k] - pose(1).right[k]) < 1e-6, `${id} ${k}`);
      assert.ok(Math.abs(pose(0.2).left[k] - pose(0.7).right[k]) < 1e-6);
      for (let t = 0; t < 1; t += 0.01) assert.ok(Math.abs(pose(t).right[k] - pose(t + 0.01).right[k]) * DEG < 9, `${id} ${k} saute à ${t}`);
    }
    assert.ok(pose(0).right.hip > 0 && pose(0).right.shoulder < pose(0.5).right.shoulder);
  }
});
test('marche : pied à plat pendant l’appui, genou jamais en hyperextension', () => {
  const { pose } = GAITS.marche;
  for (let t = 0.12; t <= 0.42; t += 0.02) { const { hip, knee, ankle } = pose(t).right; assert.ok(Math.abs(knee - hip - ankle) * DEG < 6, `${t} : ${(knee - hip - ankle) * DEG}`); }
  for (const id of ['marche', 'course', 'saut']) for (let t = 0; t < 1; t += 0.01) assert.ok(GAITS[id].pose(t).right.knee >= -0.001, id);
});
test('muscles actifs au bon moment, des deux côtés', () => {
  assert.ok(activity('marche', 'right soleus', 0.4) > 0.9 && activity('marche', 'right soleus', 0.8) < 0.1);
  assert.ok(activity('marche', 'left soleus', 0.9) > 0.9);
  assert.ok(activity('marche', 'right tibialis anterior', 0.75) > 0.9 && activity('marche', 'right tibialis anterior', 0.35) < 0.1);
  assert.equal(activity('marche', 'right deltoid', 0.4), 0);
  for (const id of Object.keys(GAITS)) {
    const actors = meta.parts.filter(p => p.layer === 1 && isActor(id, p.en));
    for (const [re] of GAITS[id].active) assert.ok(actors.some(p => re.test(p.en)), `${id} : ${re} ne désigne aucun muscle`);
    assert.deepEqual(Object.keys(GAITS[id].phases).length, meta.physiology.find(p => p.id === id).phases.length);
  }
});
test('escalier : le pied posé descend avec sa marche, le suivant se pose exactement une marche plus haut', () => {
  const ref = { ankle: [0.08, 0], ball: [0.02, 0.12] }, a = stairFoot(0.05, ref).ball, b = stairFoot(0.35, ref).ball;
  assert.ok(Math.abs((a[0] - b[0]) - 0.3 * 2 * STEP.rise) < 1e-9 && Math.abs((a[1] - b[1]) - 0.3 * 2 * STEP.depth) < 1e-9);
  // A l'instant ou le pied gauche se pose, le droit est une marche plus bas.
  const landed = stairFoot(0, ref).ball, other = stairFoot(0.5, ref).ball;
  assert.ok(Math.abs(landed[0] - other[0] - STEP.rise) < 1e-9 && Math.abs(landed[1] - other[1] - STEP.depth) < 1e-9);
  for (let t = 0; t < 1; t += 0.005) { const p = stairFoot(t, ref).ball, q = stairFoot(t + 0.005, ref).ball; assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.03, `saut à ${t}`); }
});
test('tir : la jambe qui frappe et la jambe d’appui n’ont pas les mêmes muscles actifs', () => {
  assert.ok(activity('tir', 'right psoas major', 0.5) > 0.9 && activity('tir', 'left psoas major', 0.5) === 0);
  assert.ok(activity('tir', 'left gluteus medius', 0.5) > 0.9 && activity('tir', 'right gluteus medius', 0.5) === 0);
});
test('squelette : chaque os des membres suit le bon segment', () => {
  const at = en => Object.keys(SEGMENT)[rigid(en)];
  assert.equal(at('right femur'), 'right cuisse');
  assert.equal(at('left fibula'), 'left jambe');
  assert.equal(at('distal phalanx of left big toe'), 'left orteils');
  assert.equal(at('middle phalanx of right index finger'), 'right doigts');
  assert.equal(at('third lumbar vertebra'), 'lombes');
  assert.equal(at('intervertebral disk of fourth cervical vertebra'), 'cou');
  assert.equal(at('left scapula'), 'thorax');
});
test('réflexe : le délai suit la distance et la vitesse ; rien sous le seuil ni nerf coupé', () => {
  const slow = reflexTimes(0.45, 40), fast = reflexTimes(0.45, 60);
  assert.ok(slow.muscle > fast.muscle && fast.muscle > 15 && slow.muscle < 30);
  assert.equal(reflexAnswer(0.1, null), 0);
  assert.equal(reflexAnswer(1, 'in'), 0);
  assert.ok(reflexAnswer(0.9, null) > reflexAnswer(0.3, null));
});
test('glycémie : retour à la normale sans diabète, plus haute et plus longue avec', () => {
  const after = (who, hours) => { let b = newBlood(who); b.gut += 1.5; let top = 0; for (let h = 0; h < hours; h += 0.1) { b = stepBlood(b, who, 0.1); top = Math.max(top, b.glucose); } return { end: b.glucose, top }; };
  const healthy = after('sain', 4), one = after('type1', 4), two = after('type2', 4);
  assert.ok(healthy.end > 0.7 && healthy.end < 1.1 && healthy.top > 1.05);
  assert.ok(one.end > two.end && two.end > healthy.end);
  let b = newBlood('sain'); for (let h = 0; h < 1; h += 0.1) b = stepBlood(b, 'sain', 0.1, { effort: 1 });
  assert.ok(b.glucose > 0.6, 'une heure d’effort ne provoque pas d’hypoglycémie');
  for (const who of Object.keys(PEOPLE)) assert.ok(newBlood(who).glucose > 0);
});
test('sarcomère : les filaments gardent leur longueur ; débit cardiaque au repos', () => {
  const long = sarcomere(0), short = sarcomere(1);
  assert.equal(long.A, short.A);
  assert.ok(short.I < long.I && short.H < long.H && short.length < long.length);
  assert.equal(cardiacOutput(75), 5.25);
});
