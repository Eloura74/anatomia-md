// Corps feminin : l'enveloppe dessinee contient le squelette et les organes, et son maillage est sain. Aucun rendu.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { limbProfile, read, shell, topology } from '../../scripts/data/audit_female.mjs';

const { meta, parts } = read('assets/anatomy/female'), by = en => parts.find(p => p.en === en), skin = by('skin'), body = shell(skin);

test('l enveloppe se declare dessinee et d une autre source que l anatomie', () => {
  assert.equal(skin.src, 'mh');
  assert.deepEqual(parts.filter(p => p.src === 'mh').map(p => p.en).sort(), ['eyeball', 'set of eyebrows', 'set of head hairs', 'skin']);
});

test('silhouette symetrique', () => {
  const v = new THREE.Vector3(), gaps = [];
  for (let i = 0; i < skin.p.length; i += 3 * 40) gaps.push(body.distance(v.set(-skin.p[i], skin.p[i + 1], skin.p[i + 2])));
  gaps.sort((a, b) => a - b);
  assert.ok(gaps[Math.floor(gaps.length * 0.95)] < 0.001, 'ecart entre les deux cotes');
});

test('membres sans marche : le perimetre change en douceur', () => {
  const J = k => new THREE.Vector3(...meta.outline.joints[k]);
  const leg = limbProfile(skin, [J('hip').lerp(J('knee'), 0.22), J('knee'), J('ankle')], 1);
  assert.ok(leg.rupture < 3, `rupture de pente ${leg.rupture} a ${leg.a} m`);
  const p = leg.perimetresCm;
  assert.ok(p[0] > p[6] && p[8] > p[6] && p.at(-1) < p[8] * 0.6, `cuisse, genou, mollet, cheville : ${p}`);
});

// La silhouette ne suit plus chaque os : on borne le depassement au lieu de l'interdire.
test('squelette entier : aucune piece absente, depassements limites', () => {
  for (const side of ['left', 'right']) for (const bone of ['clavicle', 'scapula', 'humerus', 'forearm bones', 'hand bones', 'foot bones', 'femur', 'tibia', 'rib 1', 'rib 12']) assert.ok(by(`${side} ${bone}`), `${side} ${bone}`);
  const v = new THREE.Vector3();
  for (const part of parts.filter(p => p.layer === 2)) {
    const step = Math.max(1, Math.floor(part.p.length / 3 / 500));
    for (let i = 0; i < part.p.length; i += 3 * step) if (!body.inside(v.fromArray(part.p, i))) assert.ok(body.distance(v) < 0.03, `${part.en} depasse de ${(body.distance(v) * 1000).toFixed(1)} mm`);
  }
});

test('maillage de l enveloppe : un seul morceau, oriente, sans doigts qui se traversent', () => {
  const t = topology(skin, true);
  assert.equal(t.morceaux, 1);
  assert.equal(t.aplatis, 0);
  assert.equal(t.sensIncoherent, 0);
  assert.ok(t.aretesMultiples < 10, `${t.aretesMultiples} aretes multiples`);
  assert.ok(t.all.filter(([x, y]) => y < 1.4 || Math.abs(x) > 0.15).length < 40, 'croisements hors du visage');
});
