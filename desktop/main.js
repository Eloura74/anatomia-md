// Application de bureau : le meme site, servi sur cet ordinateur, sans Internet.
// La classe en direct reprend le serveur du depot ; il n'ecoute le reseau que lorsqu'on la lance.
import { app, BrowserWindow, dialog, Menu, nativeTheme, session, shell } from 'electron';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Le moteur integre emploie la carte graphique meme si elle est mal classee ; a defaut, le rendu logiciel.
for (const flag of ['ignore-gpu-blocklist', 'force_high_performance_gpu', 'enable-unsafe-swiftshader']) app.commandLine.appendSwitch(flag);
// Rien ne sort de l'ordinateur : ni mises a jour de composants, ni reseau en arriere-plan du moteur.
for (const flag of ['disable-component-update', 'disable-background-networking', 'disable-domain-reliability', 'no-pings']) app.commandLine.appendSwitch(flag);
nativeTheme.themeSource = 'dark';

const here = path.dirname(fileURLToPath(import.meta.url));
const SITE = app.isPackaged ? path.join(process.resourcesPath, 'site') : path.join(here, '..');
const load = file => import(pathToFileURL(path.join(SITE, file)).href);

// Toujours le meme port quand il est libre : reglages, notes et cours sont ranges par adresse.
const PORTS = [47831, 47832, 47833];
let window = null, server = null, port = 0, teaching = false;

const listen = (instance, number, host) => new Promise((done, fail) => {
  instance.once('error', fail);
  instance.listen(number, host, () => { instance.off('error', fail); done(); });
});

async function stop() {
  if (!server) return;
  const old = server;
  server = null;
  old.closeAllConnections();
  await new Promise(done => old.close(done));
}

async function open(instance, host) {
  await stop();
  for (const number of port ? [port] : PORTS) {
    try {
      await listen(instance, number, host);
      server = instance;
      port = number;
      return;
    } catch (error) {
      if (error.code !== 'EADDRINUSE' || number === PORTS.at(-1) || port) throw error;
    }
  }
}

const home = () => `http://localhost:${port}/`;

async function explore() {
  const { createServer } = await load('scripts/dev-server.mjs');
  await open(createServer({}), '127.0.0.1');
  teaching = false;
  buildMenu();
  await window.loadURL(home());
}

async function teach() {
  const { createClassServer } = await load('scripts/classe-server.mjs');
  const classe = createClassServer();
  try {
    await open(classe.server, '0.0.0.0');
  } catch (error) {
    dialog.showErrorBox('La classe n’a pas pu démarrer', String(error.message || error));
    return explore();
  }
  teaching = true;
  buildMenu();
  // Le parametre change a chaque seance : sans lui, seule l'ancre changerait et la page ne serait pas rechargee.
  await window.loadURL(`${home()}?seance=${Date.now()}#prof=${classe.token}`);
}

async function about() {
  await dialog.showMessageBox(window, {
    type: 'info', title: 'À propos', message: `Anatomia MD ${app.getVersion()}`,
    detail: 'Atlas anatomique 3D en français, à but pédagogique. Contenu non validé par un professionnel de santé ; aucun usage diagnostique.\n\n'
      + 'Modèles : BodyParts3D © The Database Center for Life Science (CC BY-SA 2.1 Japon) ; Z-Anatomy (CC BY-SA 4.0) ; Human Reference Atlas, HuBMAP (CC BY 4.0).\n\n'
      + 'L’application fonctionne sans Internet et n’envoie aucune donnée.',
  });
}

// La page de diagnostic du moteur : pour savoir si la carte graphique sert vraiment.
function diagnose() {
  const view = new BrowserWindow({ width: 1000, height: 800, parent: window, autoHideMenuBar: true, webPreferences: { sandbox: true } });
  view.loadURL('chrome://gpu');
}

function buildMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Fichier', submenu: [{ label: 'Quitter', role: 'quit' }] },
    { label: 'Affichage', submenu: [
      { label: 'Plein écran', role: 'togglefullscreen' },
      { label: 'Agrandir', role: 'zoomIn', accelerator: 'CommandOrControl+Plus' },
      { label: 'Réduire', role: 'zoomOut' },
      { label: 'Taille normale', role: 'resetZoom' },
      { type: 'separator' },
      { label: 'Recharger', role: 'reload' },
    ] },
    { label: 'Classe', submenu: [
      { label: 'Lancer une classe en direct', enabled: !teaching, click: teach },
      { label: 'Terminer la classe', enabled: teaching, click: explore },
    ] },
    { label: 'Aide', submenu: [{ label: 'Diagnostic de la carte graphique', click: diagnose }, { label: 'À propos', click: about }] },
  ]));
}

async function start() {
  // Rien n'est demande au systeme hormis le plein ecran et la copie d'un lien.
  const allowed = new Set(['fullscreen', 'clipboard-sanitized-write']);
  // Le correcteur telecharge un dictionnaire des le demarrage, meme inutilise : aucune langue, aucune adresse.
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setSpellCheckerLanguages([]);
  session.defaultSession.setSpellCheckerDictionaryDownloadURL('http://localhost:9/');
  session.defaultSession.setPermissionRequestHandler((_, permission, answer) => answer(allowed.has(permission)));
  window = new BrowserWindow({
    width: 1440, height: 900, minWidth: 380, minHeight: 560, show: false, backgroundColor: '#0b1016', title: 'Anatomia MD',
    // Sans correcteur orthographique : il irait chercher ses dictionnaires sur Internet.
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
  });
  window.once('ready-to-show', () => { window.maximize(); window.show(); });
  // Les liens vers les sources s'ouvrent dans le navigateur de la personne, jamais dans l'application.
  const outside = url => { if (/^https:\/\//.test(url)) shell.openExternal(url); };
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(home())) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true } };
    outside(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith(home())) return;
    event.preventDefault();
    outside(url);
  });
  if (!existsSync(path.join(SITE, 'public', 'index.html'))) {
    dialog.showErrorBox('Anatomia MD', 'Les fichiers de l’atlas sont absents : réinstallez l’application.');
    return app.quit();
  }
  await explore();
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (window) { if (window.isMinimized()) window.restore(); window.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(start).catch(error => { dialog.showErrorBox('Anatomia MD', String(error.stack || error)); app.quit(); });
}
