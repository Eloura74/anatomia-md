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
  'Complement du corps masculin : "Z-Anatomy - The libre 3D atlas of anatomy - CC-BY-SA 4.0" (Gauthier Kervyn, Lluis Vinent Juanico),',
  "d'apres BodyParts3D, The Database Center for Life Science, CC-BY-SA 2.1 Japan. https://github.com/LluisV/Z-Anatomy",
  'licence CC BY-SA 4.0 : https://creativecommons.org/licenses/by-sa/4.0/',
  'Nerfs craniens : "Cranial Nerves and Foramina", University of Dundee, CAHID, CC BY 4.0.',
  'Modifications : recalage, simplification, quantification, noms francais. Les modeles derives restent sous la meme licence.',
  "Ne sont pas repris : l'oreille interne et le rein (sources sans usage commercial), l'encephale et la substance blanche.",
  '',
  'Organes detailles : Human Reference Atlas (HuBMAP, NIH), corps masculin et feminin v2.0, https://humanatlas.io',
  'licence Creative Commons Attribution 4.0 International (CC BY 4.0)',
  'https://creativecommons.org/licenses/by/4.0/',
  "Construit a partir du Visible Human (National Library of Medicine) et de l'atlas cerebral Allen.",
  'Modifications : quantification, triangles redondants retires (0,01 mm), gros vaisseaux recoupes pres du coeur,',
  'couleurs et grain de surface illustratifs, noms francais ajoutes, noms errones de la source corriges',
  '(cotes gauche/droite inverses, trois aires corticales marquees a verifier).',
  '',
  'Corps feminin (objets de reference 3D, CC BY 4.0), auteurs : Kristen Browne et Heidi Schlehlein.',
  'Uterus : https://doi.org/10.48539/HBM228.JBNJ.299',
  'Sein : https://doi.org/10.48539/HBM378.VWZG.633 et https://doi.org/10.48539/HBM989.SNHP.535',
  'Placenta : https://doi.org/10.48539/HBM796.CQJZ.982',
  'Bassin : https://doi.org/10.48539/HBM427.CCRP.887',
  'Les trompes, ovaires, ligaments et vaisseaux feminins viennent du meme fichier (HuBMAP CCF 3D Reference Object Library).',
  '',
  "Fiches d'anatomie (texte francais redige pour ce projet, non relu) : faits tires de",
  '- OpenStax, Anatomy and Physiology 2e, https://openstax.org/details/books/anatomy-and-physiology-2e',
  '  (ouvrage sous licence CC BY-NC-SA 4.0 ; aucun texte ni image recopie) ;',
  '- Uberon, ontologie anatomique, https://uberon.org, licence CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/) :',
  '  definitions reformulees en francais, identifiant du terme cite sur chaque fiche.',
  '',
  'Voix : textes enregistres a l avance avec une synthese vocale (aucune voix en direct, aucun envoi).',
  'Modele Kokoro-82M (hexgrad), licence Apache 2.0, https://huggingface.co/hexgrad/Kokoro-82M',
  'Voix francaise ff_siwis, entrainee sur la base SIWIS (Universite d Edimbourg), CC BY 4.0,',
  'https://datashare.is.ed.ac.uk/handle/10283/2353',
];
const LIBRARIES = [['three', 'LICENSE'], ['three-mesh-bvh', 'LICENSE'], ['meshoptimizer', 'LICENSE.md'], ['qrcode-generator', 'LICENSE'], ['@fontsource/chakra-petch', 'LICENSE'], ['@fontsource/andika', 'LICENSE']];

export async function licences() {
  const parts = [...MODELS];
  for (const [name, file] of LIBRARIES) {
    const text = await readFile(path.join(PATHS.modules, name, file), 'utf8')
      .catch(() => 'Licence MIT, (c) Kazuhiko Arase. https://github.com/kazuhikoarase/qrcode-generator');
    parts.push('', '='.repeat(70), name, '='.repeat(70), text);
  }
  return parts.join('\n') + '\n';
}
