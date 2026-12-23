// content/lexique/ est la reference. L'application Unreal en garde une copie dans son dossier Content.
// usage : npm run sync:unreal
import { copyFile } from 'node:fs/promises';
import path from 'node:path';
import { PATHS } from './lib/paths.mjs';

export const SHARED = ['fiches_fr.txt', 'noms_fr.tsv', 'organes_fr.tsv', 'visites_fr.txt'];
for (const name of SHARED) await copyFile(path.join(PATHS.lexique, name), path.join(PATHS.unrealLexique, name));
console.log(`Lexique copie dans ${path.relative(process.cwd(), PATHS.unrealLexique)} : ${SHARED.join(', ')}`);
