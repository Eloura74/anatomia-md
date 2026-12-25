// Essai local du site et de la fonction serveur, avec les en-tetes de vercel.json.
// usage : npm run dev   (port 8765, ou PORT=...)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from '../server/app.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const config = JSON.parse(await readFile(path.join(ROOT, 'vercel.json'), 'utf8'));
const HEADERS = Object.fromEntries(config.headers[0].headers.map(h => [h.key, h.value]));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.opus': 'audio/ogg', '.jpg': 'image/jpeg',
  '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8',
};

// Fichiers du site construit, avec les en-tetes de securite.
export async function serveFile(url, res) {
  try {
    const file = path.join(PUBLIC, path.normalize(decodeURIComponent(url.pathname)));
    if (!file.startsWith(PUBLIC)) throw new Error('hors du site');
    const target = url.pathname.endsWith('/') ? path.join(file, 'index.html') : file;
    const body = await readFile(target);
    res.writeHead(200, { ...HEADERS, 'content-type': TYPES[path.extname(target)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404, HEADERS);
    res.end('introuvable');
  }
}

// Routes de la fonction serveur (comptes, organes payants).
export async function serveApi(req, res, url, env) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const request = new Request(url, {
    method: req.method, headers: req.headers,
    body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
  });
  const response = await handle(request, env);
  res.writeHead(response.status, { ...HEADERS, ...Object.fromEntries(response.headers) });
  res.end(Buffer.from(await response.arrayBuffer()));
}

export function createServer(env = process.env) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith('/api/')) return serveApi(req, res, url, env);
    await serveFile(url, res);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 8765);
  createServer().listen(port, () => console.log(`http://localhost:${port}`));
}
