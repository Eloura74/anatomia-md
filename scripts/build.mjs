// Construit le site et la version hors ligne a partir de web/, content/ et assets/.
//   public/        site statique deploye (donnees, script regroupe, service worker)
//   dist/offline/  un seul fichier HTML autonome, utilise par l'installateur Windows
// Les organes de l'offre payante ne sont pas copies dans public/ : la fonction api/ les lit dans assets/.
// usage : npm run build
import { createHash } from 'node:crypto';
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { PATHS } from './lib/paths.mjs';
import { levels } from './lib/levels.mjs';
import { anatomy, cards, correct, INCOMPLETE, muscles, paths, physiology, supplies, tours, tutorial } from './lib/content.mjs';
import { lighten } from './lib/lod.mjs';
import { licences } from './lib/licences.mjs';
import { muscleLinks } from './lib/muscle-links.mjs';
import { relations } from './lib/relations.mjs';

const ENTRY = { script: 'main.js', style: 'styles/index.css' };
const FONTS = Object.fromEntries([500, 600].map(weight => [`chakra-${weight}.woff2`,
  path.join(PATHS.modules, '@fontsource', 'chakra-petch', 'files', `chakra-petch-latin-${weight}-normal.woff2`)]));
// Andika (SIL) : dessinee pour les lecteurs debutants. Niveau primaire.
for (const weight of [400, 700]) FONTS[`andika-${weight}.woff2`] = path.join(PATHS.modules, '@fontsource', 'andika', 'files', `andika-latin-${weight}-normal.woff2`);
const source = name => path.join(PATHS.src, name);
const text = file => readFile(file, 'utf8');
const json = async file => JSON.parse(await text(file));
const exists = file => stat(file).then(() => true, () => false);

async function walk(folder) {
  const out = [];
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const file = path.join(folder, entry.name);
    out.push(...entry.isDirectory() ? await walk(file) : [file]);
  }
  return out.sort();
}

async function bundle(entry, options) {
  const result = await esbuild.build({
    entryPoints: [source(entry)], bundle: true, minify: true, write: false, legalComments: 'inline', ...options,
  });
  return result.outputFiles[0].text;
}

// <!-- include: fichier.html --> est remplace par le contenu de ce fichier.
async function expand(html) {
  const tags = [...html.matchAll(/<!-- include: ([\w./-]+) -->\n?/g)];
  for (const [tag, name] of tags) {
    const part = await expand(await text(source(name)));
    html = html.replace(tag, () => part);
  }
  return html;
}

async function load() {
  const plans = await json(PATHS.plans);
  const meta = await json(path.join(PATHS.body, 'atlas.json'));
  meta.groups = meta.groups.filter(g => !INCOMPLETE.has(g.en));
  const names = new Set([...meta.parts.map(p => p.en), ...meta.groups.map(g => g.en)]);
  meta.cards = await cards();
  meta.tours = await tours(names);
  meta.physiology = await physiology();
  [meta.comparison] = await physiology('comparaison_fr.txt');
  meta.tutorial = await tutorial();
  meta.muscles = await muscles();
  meta.links = muscleLinks(meta.muscles);
  meta.paths = await paths(names, new Set(meta.physiology.map(p => p.id)));
  // Corps feminin : memes textes, mais ni les visites (noms du corps masculin) ni les animations du corps entier.
  const female = await json(path.join(PATHS.female, 'atlas.json'));
  Object.assign(female, { cards: meta.cards, tours: [], physiology: meta.physiology, comparison: meta.comparison, muscles: meta.muscles, links: meta.links, tutorial: meta.tutorial, paths: [] });
  const catalog = await json(path.join(PATHS.organs, 'organs.json'));
  for (const organ of catalog.organs) organ.premium = !plans.free_organs.includes(organ.id);
  await correct(meta, catalog, female);
  // Fiches d'anatomie (apres correction des noms) et voisinages mesures sur les maillages.
  const named = [...[meta, female].flatMap(m => [...m.parts, ...m.groups]), ...catalog.organs.flatMap(o => o.parts)];
  const { list, index, unused } = await anatomy(named.map(s => s.en));
  if (unused.length) throw new Error(`content/lexique/anatomie_fr.txt : noms sans structure : ${unused.join(' ; ')}`);
  meta.anatomy = female.anatomy = { list, index };
  meta.supplies = female.supplies = await supplies(named.map(s => s.en));
  await levels(meta, female, catalog);
  meta.near = (await relations(meta, PATHS.body)).near;
  female.near = (await relations(female, PATHS.female)).near;
  const unknown = plans.free_organs.filter(id => !catalog.organs.some(o => o.id === id));
  if (unknown.length) throw new Error(`server/plans.json : organes inconnus ${unknown}`);
  return { meta, female, catalog };
}

export async function build({ offline = true } = {}) {
  const { meta, female, catalog } = await load();
  const layers = Object.entries(meta.files).map(([layer, info]) => [layer, path.join(PATHS.body, info.name)]);
  const femaleLayers = Object.entries(female.files).map(([layer, info]) => [layer, path.join(PATHS.female, info.name)]);
  const organFile = organ => path.join(PATHS.organs, `organ_${organ.id}.bin`);
  const thumb = organ => path.join(PATHS.organs, 'thumbs', `${organ.id}.jpg`);

  const heavy = async list => Object.fromEntries(await Promise.all(list.map(async ([layer, file]) => [layer, await readFile(file)])));
  const light = await lighten(meta, await heavy(layers)), femaleLight = await lighten(female, await heavy(femaleLayers));

  // L'empreinte des sources et des donnees sert de numero de version au cache.
  const digest = createHash('sha256');
  for (const file of [...await walk(PATHS.src), ...layers.map(l => l[1]), ...femaleLayers.map(l => l[1]), ...catalog.organs.map(organFile)]) digest.update(await readFile(file));
  digest.update(JSON.stringify(meta) + JSON.stringify(female) + JSON.stringify(catalog));
  const version = digest.digest('hex').slice(0, 10);

  const script = await bundle(ENTRY.script, { format: 'iife', target: 'es2022', define: { BUILD: JSON.stringify(version) } });
  const style = await bundle(ENTRY.style, { external: ['fonts/*'] });
  const html = await expand(await text(source('index.html')));
  const boot = await text(source('pwa/boot.js'));
  const notices = await licences();

  // ---- site
  const out = (...parts) => path.join(PATHS.public, ...parts);
  await rm(PATHS.public, { recursive: true, force: true });
  await mkdir(out('data', 'thumbs'), { recursive: true });
  await writeFile(out('data', 'atlas.json'), JSON.stringify(meta));
  for (const [layer, file] of layers) await cp(file, out('data', `layer${layer}.bin`));
  for (const [layer, bytes] of Object.entries(light)) await writeFile(out('data', `lod${layer}.bin`), bytes);
  for (const [layer, bytes] of Object.entries(femaleLight)) await writeFile(out('data', `f_lod${layer}.bin`), bytes);
  await writeFile(out('data', 'atlas_f.json'), JSON.stringify(female));
  for (const [layer, file] of femaleLayers) await cp(file, out('data', `f_layer${layer}.bin`));
  const web = structuredClone(catalog);
  for (const organ of web.organs) {
    if (!organ.premium) await cp(organFile(organ), out('data', `organ_${organ.id}.bin`));
    if (await exists(thumb(organ))) {
      await cp(thumb(organ), out('data', 'thumbs', `${organ.id}.jpg`));
      organ.thumb = `data/thumbs/${organ.id}.jpg?v=${version}`;
    }
  }
  await writeFile(out('data', 'organs.json'), JSON.stringify(web));
  const head = `<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icons/icon-192.png">\n`
    + `<script src="boot.js?v=${version}"></script>\n<link rel="stylesheet" href="style.css?v=${version}">`;
  await writeFile(out('index.html'), html.replace('<!-- head -->', () => head).replace('<!-- app -->', () => `<script src="app.js?v=${version}"></script>`));
  await writeFile(out('app.js'), script);
  await writeFile(out('style.css'), style);
  await writeFile(out('boot.js'), boot);
  await writeFile(out('sw.js'), (await text(source('pwa/sw.js'))).replaceAll('__BUILD__', version));
  await cp(source('static'), PATHS.public, { recursive: true });
  await writeFile(out('licences.txt'), notices);
  // Textes enregistres : ceux du depot (visites, animations, organes), plus le jeu complet s'il a ete produit ici.
  await mkdir(out('voice'), { recursive: true });
  const clips = new Set();
  for (const folder of [PATHS.voice, PATHS.voiceFull]) {
    if (!await exists(folder)) continue;
    for (const name of (await readdir(folder)).filter(n => n.endsWith('.opus'))) {
      await cp(path.join(folder, name), out('voice', name));
      clips.add(name.slice(0, -5));
    }
  }
  await writeFile(out('voice', 'index.json'), JSON.stringify({ keys: [...clips].sort() }));
  await mkdir(out('fonts'), { recursive: true });
  for (const [name, file] of Object.entries(FONTS)) await cp(file, out('fonts', name));

  // ---- version hors ligne : tout dans un seul fichier
  if (offline) {
    const base64 = async file => (await readFile(file)).toString('base64');
    const blobs = { atlas: JSON.stringify(meta) };
    for (const [layer, file] of layers) blobs[`layer${layer}`] = JSON.stringify({ b64: await base64(file) });
    blobs.atlas_f = JSON.stringify(female);
    for (const [layer, file] of femaleLayers) blobs[`f_layer${layer}`] = JSON.stringify({ b64: await base64(file) });
    const full = structuredClone(catalog);
    for (const organ of full.organs) {
      organ.premium = false;
      blobs[`organ_${organ.id}`] = JSON.stringify({ b64: await base64(organFile(organ)) });
      if (await exists(thumb(organ))) organ.thumb = `data:image/jpeg;base64,${await base64(thumb(organ))}`;
    }
    blobs.organs = JSON.stringify(full);
    const embedded = Object.entries(blobs)
      .map(([name, data]) => `<script type="application/json" id="data-${name}">${data.replaceAll('</', '<\\/')}</script>\n`).join('');
    const inline = code => code.replaceAll('</script', '<\\/script');
    let offlineStyle = style;
    for (const [name, file] of Object.entries(FONTS)) offlineStyle = offlineStyle.replaceAll(`fonts/${name}`, `data:font/woff2;base64,${await base64(file)}`);
    const single = html
      .replace('<!-- head -->', () => `<script>${inline(boot)}</script>\n<style>\n${offlineStyle}</style>`)
      .replace('<a href="confidentialite.html" target="_blank" rel="noopener">Confidentialité</a> · <a href="mentions.html" target="_blank" rel="noopener">Mentions légales</a>', '')
      .replace('<!-- app -->', () => `${embedded}<script>\n${inline(script)}</script>`);
    await mkdir(PATHS.offline, { recursive: true });
    await writeFile(path.join(PATHS.offline, 'AnatomiaMD.html'), single);
    await writeFile(path.join(PATHS.offline, 'LICENCES.txt'), '\ufeff' + notices.replaceAll('\n', '\r\n'));
  }
  return version;
}

const size = async folder => Math.round((await Promise.all((await walk(folder)).map(f => stat(f)))).reduce((n, s) => n + s.size, 0) / 1024);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const offline = !process.argv.includes('--web');
  const version = await build({ offline });
  console.log(`version ${version} · public : ${await size(PATHS.public)} Ko${offline ? ` · hors ligne : ${await size(PATHS.offline)} Ko` : ''}`);
}
