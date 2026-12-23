// Mentions des composants tiers, jointes au site et a la version hors ligne.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PATHS } from './paths.mjs';

const MODELS = [
  'ANATOMIA MD - composants tiers',
  '',
  'Modeles anatomiques : BodyParts3D version 3.0, (C) The Database Center for Life Science,',
  'licence Creative Commons Attribution - Partage dans les memes conditions 2.1 Japon (CC BY-SA 2.1 JP)',
  'https://creativecommons.org/licenses/by-sa/2.1/jp/',
  'Copie obtenue via https://github.com/Kevin-Mattheus-Moerman/BodyParts3D',
  'Modifications : surfaces simplifiees et quantifiees. Les modeles derives restent sous la meme licence.',
  '',
  'Organes detailles : Human Reference Atlas (HuBMAP, NIH), corps masculin v2.0, https://humanatlas.io',
  'licence Creative Commons Attribution 4.0 International (CC BY 4.0)',
  'https://creativecommons.org/licenses/by/4.0/',
  "Construit a partir du Visible Human (National Library of Medicine) et de l'atlas cerebral Allen.",
  'Modifications : quantification, triangles redondants retires (0,01 mm), gros vaisseaux recoupes pres du coeur,',
  'couleurs et grain de surface illustratifs, noms francais ajoutes, noms errones de la source corriges',
  '(cotes gauche/droite inverses, trois aires corticales marquees a verifier).',
];
const LIBRARIES = [['three', 'LICENSE'], ['three-mesh-bvh', 'LICENSE'], ['meshoptimizer', 'LICENSE.md'], ['qrcode-generator', 'LICENSE'], ['@fontsource/chakra-petch', 'LICENSE']];

export async function licences() {
  const parts = [...MODELS];
  for (const [name, file] of LIBRARIES) {
    const text = await readFile(path.join(PATHS.modules, name, file), 'utf8')
      .catch(() => 'Licence MIT, (c) Kazuhiko Arase. https://github.com/kazuhikoarase/qrcode-generator');
    parts.push('', '='.repeat(70), name, '='.repeat(70), text);
  }
  return parts.join('\n') + '\n';
}
