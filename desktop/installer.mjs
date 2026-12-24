// Fabrique l'installateur Windows a partir du dossier prepare par electron-builder.
// Ecrit a la main plutot que laisse a electron-builder : se construit aussi sous Linux, et le
// desinstalleur ne retire que les fichiers poses, jamais un dossier entier.
import { readdir, stat, writeFile, readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, '..', 'dist', 'desktop');
const source = path.join(out, 'win-unpacked');
const { version } = JSON.parse(await readFile(path.join(here, 'package.json'), 'utf8'));
// Reglage de mise a jour automatique : l'application n'en a pas.
const SKIP = new Set(['app-update.yml']);

const files = [], folders = [];
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { await walk(full); folders.push(full); } else if (!SKIP.has(entry.name)) files.push(full);
  }
}
await walk(source);
const windows = file => path.relative(source, file).split(path.sep).join('\\').replaceAll('$', '$$');
let bytes = 0;
for (const file of files) bytes += (await stat(file)).size;

const install = files.map(f => `  SetOutPath "$INSTDIR${path.dirname(f) === source ? '' : `\\${windows(path.dirname(f))}`}"\n  File "${f}"`);
const remove = [...files.map(f => `  Delete "$INSTDIR\\${windows(f)}"`), ...folders.map(f => `  RMDir "$INSTDIR\\${windows(f)}"`)];
await writeFile(path.join(out, 'fichiers.nsh'), `!macro Installer\n${install.join('\n')}\n!macroend\n!macro Retirer\n${remove.join('\n')}\n!macroend\n`);

const target = path.join(out, `AnatomiaMD-Installation-${version}.exe`);
const run = spawnSync(process.env.MAKENSIS || 'makensis', ['-V2', '-INPUTCHARSET', 'UTF8', `-DVERSION=${version}`, `-DOUT=${target}`,
  `-DLIST=${path.join(out, 'fichiers.nsh')}`, `-DICON=${path.join(here, '..', 'web', 'installer', 'anatomia.ico')}`,
  `-DSIZE=${Math.round(bytes / 1024)}`, path.join(here, 'installer.nsi')], { stdio: 'inherit' });
if (run.error) console.error(`makensis introuvable (installez NSIS, ou donnez son chemin dans MAKENSIS) : ${run.error.message}`);
if (run.status !== 0) process.exit(run.status || 1);
console.log(`${target} : ${((await stat(target)).size / 1e6).toFixed(1)} Mo (${files.length} fichiers)`);
