// Prepare le projet natif a partir du site construit (npm run build a la racine).
// usage : node prepare.mjs android|ios [--essai]     (--essai : ajoute les controles automatiques de probe.js)
// Les dossiers android/ et ios/ sont fabriques a chaque fois : tout ce qui nous appartient est dans natif/ et icones/.
import { execFile, execFileSync } from 'node:child_process';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..'), at = (...p) => path.join(here, ...p);
const target = process.argv[2], trial = process.argv.includes('--essai');
if (!['android', 'ios'].includes(target)) throw new Error('usage : node prepare.mjs android|ios [--essai]');
const { version } = JSON.parse(await readFile(at('package.json'), 'utf8'));
const [major, minor, patch] = version.split('.').map(Number), code = major * 10000 + minor * 100 + patch;

// Remplacement exact : un modele Capacitor qui change fait echouer la fabrication, au lieu de passer inapercu.
async function edit(file, pairs) {
  let text = await readFile(file, 'utf8');
  for (const [from, to] of pairs) {
    if (!(from instanceof RegExp ? from.test(text) : text.includes(from))) throw new Error(`${file} : « ${from} » introuvable`);
    text = from instanceof RegExp ? text.replace(from, to) : text.replaceAll(from, to);
  }
  await writeFile(file, text);
}

// ---- Le site, complet et sans serveur
await rm(at('www'), { recursive: true, force: true });
await cp(path.join(root, 'public'), at('www'), { recursive: true });
for (const name of ['sw.js', 'manifest.webmanifest']) await rm(at('www', name), { force: true });
const organs = path.join(root, 'assets', 'anatomy', 'organs'), catalog = JSON.parse(await readFile(at('www', 'data', 'organs.json'), 'utf8'));
for (const organ of catalog.organs) {
  organ.premium = false;
  await cp(path.join(organs, `organ_${organ.id}.bin`), at('www', 'data', `organ_${organ.id}.bin`));
}
await writeFile(at('www', 'data', 'organs.json'), JSON.stringify(catalog));
await cp(at('natif', 'ancien.html'), at('www', 'ancien.html'));
await edit(at('www', 'index.html'), [
  [', viewport-fit=cover', ''], // les marges de l'encoche sont faites par l'application
  ['<link rel="manifest" href="manifest.webmanifest">\n', ''],
  ...(trial ? [['</body>', '<script src="probe.js"></script></body>']] : []),
]);
if (trial) await cp(at('probe.js'), at('www', 'probe.js'));

// iOS ne lit pas l'Opus dans un fichier Ogg avant iOS 18 ; le meme son, sans reencodage, passe dans un fichier CAF.
if (target === 'ios') {
  const voice = at('www', 'voice'), names = (await readdir(voice)).filter(n => n.endsWith('.opus')), run = promisify(execFile);
  await Promise.all(Array.from({ length: os.cpus().length * 2 }, async () => {
    for (let name; (name = names.pop());) {
      await run('ffmpeg', ['-v', 'error', '-y', '-i', path.join(voice, name), '-map_metadata', '-1', '-c', 'copy', path.join(voice, name.replace(/opus$/, 'caf'))]);
      await rm(path.join(voice, name));
    }
  }));
}

// ---- Le projet natif
const cap = (...args) => execFileSync(process.execPath, [at('node_modules', '@capacitor', 'cli', 'bin', 'capacitor'), ...args], { cwd: here, stdio: 'inherit' });
await rm(at(target), { recursive: true, force: true });
cap('add', target);

if (target === 'android') {
  const app = at('android', 'app'), res = path.join(app, 'src', 'main', 'res');
  await edit(path.join(app, 'build.gradle'), [[/versionCode 1\b/, `versionCode ${code}`], [/versionName "1\.0"/, `versionName "${version}"`], [/minifyEnabled true/, 'minifyEnabled false']]);
  await cp(at('natif', 'MainActivity.java'), path.join(app, 'src', 'main', 'java', 'fr', 'anatomiamd', 'atlas', 'MainActivity.java'));
  await cp(at('natif', 'styles.xml'), path.join(res, 'values', 'styles.xml'));
  await edit(path.join(res, 'values', 'ic_launcher_background.xml'), [['#FFFFFF', '#0F1820']]);
  for (const folder of await readdir(res)) {
    if (/^drawable/.test(folder)) await rm(path.join(res, folder, 'splash.png'), { force: true });
    if (/^mipmap-.*dpi$/.test(folder)) await rm(path.join(res, folder), { recursive: true });
  }
  await mkdir(path.join(res, 'mipmap-xxxhdpi'));
  await cp(at('icones', 'avant-plan-432.png'), path.join(res, 'mipmap-xxxhdpi', 'ic_launcher_foreground.png'));
} else {
  const app = at('ios', 'App', 'App'), icons = path.join(app, 'Assets.xcassets');
  await cp(at('natif', 'App.swift'), path.join(app, 'App.swift'));
  await cp(at('icones', 'icone-1024.png'), path.join(icons, 'AppIcon.appiconset', 'AppIcon-512@2x.png'));
  for (const name of (await readdir(path.join(icons, 'Splash.imageset'))).filter(n => n.endsWith('.png'))) await cp(at('icones', 'lancement-1366.png'), path.join(icons, 'Splash.imageset', name));
  await edit(at('ios', 'App', 'App.xcodeproj', 'project.pbxproj'), [[/MARKETING_VERSION = 1\.0;/g, `MARKETING_VERSION = ${version};`], [/CURRENT_PROJECT_VERSION = 1;/g, `CURRENT_PROJECT_VERSION = ${code};`]]);
  await edit(path.join(app, 'Info.plist'), [
    [/<string>armv7<\/string>/, '<string>arm64</string>'],
    [/(<key>CFBundleDevelopmentRegion<\/key>\s*<string>)en/, '$1fr'],
    // iPhone : l'interface est dessinee pour la hauteur. L'iPad garde tous les sens.
    [/(<key>UISupportedInterfaceOrientations<\/key>\s*<array>\s*<string>UIInterfaceOrientationPortrait<\/string>)\s*<string>UIInterfaceOrientationLandscapeLeft<\/string>\s*<string>UIInterfaceOrientationLandscapeRight<\/string>/, '$1'],
    // Aucun chiffrement propre : evite la question a chaque envoi sur TestFlight.
    ['<key>LSRequiresIPhoneOS</key>', '<key>ITSAppUsesNonExemptEncryption</key>\n\t<false/>\n\t<key>LSRequiresIPhoneOS</key>'],
  ]);
}
console.log(`${target} ${version} (${code})${trial ? ', version d’essai' : ''}`);
