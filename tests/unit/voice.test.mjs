// Narration : empreintes stables, et chaque texte guide du depot a son enregistrement.
import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { voiceKey } from '../../shared/voice-key.mjs';
import { physiology } from '../../scripts/lib/content.mjs';
import { PATHS } from '../../scripts/lib/paths.mjs';
import { jointsOf } from '../../web/src/features/physiology/motion.js';

test('empreinte : les espaces ne comptent pas, le reste oui', () => {
  assert.equal(voiceKey('  Fléchit   le coude. '), voiceKey('Fléchit le coude.'));
  assert.notEqual(voiceKey('Fléchit le coude.'), voiceKey('Étend le coude.'));
});

test('chaque phase d animation a son enregistrement', async () => {
  const missing = [];
  for (const scenario of await physiology()) for (const phase of scenario.phases) {
    await access(path.join(PATHS.voice, `${voiceKey(phase.text)}.opus`)).catch(() => missing.push(`${scenario.id}/${phase.id}`));
  }
  assert.deepEqual(missing, [], 'relancer scripts/voice/record.py (voir en tete du fichier)');
});

test('muscles et mouvements', () => {
  assert.deepEqual(jointsOf('right brachialis'), ['coude']);
  assert.deepEqual(jointsOf('medial head of right gastrocnemius'), ['genou', 'cheville']);
  assert.deepEqual(jointsOf('right soleus'), ['cheville']);
  assert.deepEqual(jointsOf('right trapezius'), []);
});
