// Serveur de classe : le site et la seance en direct, sur l'ordinateur du professeur.
// usage : npm run classe   (port 8766, ou PORT=...). Les eleves rejoignent par le meme reseau Wi-Fi.
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRoom } from '../server/classe.mjs';
import { serveFile, serveApi } from './dev-server.mjs';

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

// Adresses de cet ordinateur sur les reseaux locaux, les plus probables d'abord.
export function addresses(interfaces = os.networkInterfaces()) {
  const all = Object.entries(interfaces).flatMap(([name, list]) => (list || [])
    .filter(a => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .map(a => ({ name, address: a.address })));
  const virtual = n => /virtual|vmware|vbox|vethernet|docker|wsl|hyper-v|loopback/i.test(n);
  const rank = a => (virtual(a.name) ? 2 : /^(192\.168|10\.)/.test(a.address) ? 0 : 1);
  return all.sort((a, b) => rank(a) - rank(b)).map(a => a.address);
}

// Ouvre la page du professeur dans le navigateur par defaut.
function browse(url) {
  const [command, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
    : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
  spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}

const json = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(JSON.stringify(body));
};

async function body(req, limit = 16_000) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    if ((size += chunk.length) > limit) return null;
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks)); } catch { return null; }
}

export function createClassServer({ room = createRoom(), token = randomBytes(18).toString('base64url') } = {}) {
  const secret = Buffer.from(token);
  // Le professeur agit depuis l'ordinateur qui fait tourner le serveur, avec la cle affichee au demarrage.
  const isTeacher = (req, key) => {
    const given = Buffer.from(String(key || ''));
    return LOOPBACK.has(req.socket.remoteAddress) && given.length === secret.length && timingSafeEqual(given, secret);
  };

  let streams = 0;
  async function route(req, res) {
    const url = new URL(req.url, 'http://classe');
    // En classe, ni comptes ni paiement : la fonction serveur tourne sans aucun reglage.
    if (url.pathname.startsWith('/api/')) return serveApi(req, res, url, {});
    if (!url.pathname.startsWith('/classe/')) return serveFile(url, res);

    if (url.pathname === '/classe/info' && req.method === 'GET') {
      const port = server.address().port;
      return json(res, 200, {
        service: 'anatomia-classe',
        ...(isTeacher(req, req.headers['x-prof']) && { code: room.code, join: addresses().map(a => `http://${a}:${port}/#classe=${room.code}`) }),
      });
    }
    if (url.pathname === '/classe/events' && req.method === 'GET') {
      const teacher = isTeacher(req, url.searchParams.get('prof'));
      if (!teacher && url.searchParams.get('code') !== room.code) return json(res, 403, { error: 'code' });
      if (streams >= 1000) return json(res, 503, { error: 'complet' });
      streams++;
      const asked = url.searchParams.get('id') || '';
      const id = /^[a-z0-9]{8,40}$/.test(asked) ? asked : req.socket.remoteAddress;
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      res.write('retry: 2000\n\n');
      const leave = room.join(teacher ? 'teacher' : 'student', id, state => res.write(`data: ${JSON.stringify(state)}\n\n`));
      const beat = setInterval(() => res.write(': \n\n'), 20_000);
      req.on('close', () => { streams--; clearInterval(beat); leave(); });
      return;
    }
    if (url.pathname === '/classe/prof' && req.method === 'POST') {
      if (!isTeacher(req, req.headers['x-prof'])) return json(res, 403, { error: 'professeur' });
      const message = await body(req, 400_000); // un sujet d'examen tient largement dessous
      return room.teach(message) ? json(res, 200, { ok: true }) : json(res, 400, { error: 'message' });
    }
    if (url.pathname === '/classe/rep' && req.method === 'POST') {
      const message = await body(req, 500);
      if (message?.code !== room.code) return json(res, 403, { error: 'code' });
      return room.answer(message) ? json(res, 200, { ok: true }) : json(res, 409, { error: 'reponse' });
    }
    if (url.pathname === '/classe/copie' && req.method === 'POST') {
      const message = await body(req, 1500);
      if (message?.code !== room.code) return json(res, 403, { error: 'code' });
      return room.sit(message) ? json(res, 200, { ok: true }) : json(res, 409, { error: 'copie' });
    }
    json(res, 404, { error: 'introuvable' });
  }
  // Une requete tordue ne doit jamais arreter la seance.
  const server = http.createServer((req, res) => route(req, res).catch(() => {
    if (!res.headersSent) json(res, 400, { error: 'requete' });
    else res.end();
  }));
  return { server, room, token };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const site = path.join(fileURLToPath(new URL('../public/', import.meta.url)), 'index.html');
  if (!existsSync(site)) {
    console.error('Le site n’est pas encore construit : lancez d’abord « npm run build ».');
    process.exit(1);
  }
  const port = Number(process.env.PORT || 8766);
  const { server, room, token } = createClassServer();
  server.on('error', error => {
    console.error(error.code === 'EADDRINUSE' ? `Le port ${port} est déjà pris : une classe tourne peut-être déjà.` : String(error));
    process.exit(1);
  });
  server.listen(port, '0.0.0.0', () => {
    const list = addresses();
    console.log('\nAnatomia MD, classe en direct\n');
    console.log(`Professeur, sur cet ordinateur : http://localhost:${port}/#prof=${token}`);
    console.log(list.length
      ? `Élèves, sur le même réseau   : http://${list[0]}:${port}/#classe=${room.code}  (le QR code s'affiche sur la page du professeur)`
      : 'Aucun réseau local détecté : connectez cet ordinateur au Wi-Fi de la salle.');
    console.log('\nSi Windows demande une autorisation réseau, acceptez pour les réseaux privés.');
    console.log('Rien n’est écrit sur le disque. Exportez les notes d’un examen avant de fermer cette fenêtre.\n');
    if (process.argv.includes('--ouvrir')) browse(`http://localhost:${port}/#prof=${token}`);
  });
}
