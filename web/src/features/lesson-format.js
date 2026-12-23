// Forme d'un cours, et son encodage dans un lien. Un cours peut venir de n'importe qui :
// seuls les champs attendus sont gardes, avec des longueurs bornees.
const VIEW_KEYS = ['m', 'l', 's', 'iso', 'r', 'x', 'cl', 't', 'e', 'cam', 'o', 'sh'];
const LIMIT = 300_000; // octets decompresses

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

export function cleanLesson(data) {
  if (!data || !Array.isArray(data.steps)) return null;
  const steps = data.steps.slice(0, 60).map(s => {
    if (!s || typeof s.view !== 'object' || !['c', 'o'].includes(s.view?.m)) return null;
    // Les valeurs sont relues comme celles d'un lien de vue : toutes en texte.
    const view = Object.fromEntries(VIEW_KEYS.filter(k => ['string', 'number'].includes(typeof s.view[k])).map(k => [k, String(s.view[k]).slice(0, 2000)]));
    return { title: text(s.title, 120), text: text(s.text, 1200), view };
  }).filter(Boolean);
  return { title: text(data.title, 120) || 'Cours', steps };
}

const toBase64 = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const fromBase64 = code => Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));

async function pipe(bytes, stream, limit) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    // Arret avant d'occuper la memoire : un lien piege peut se deplier demesurement.
    if ((size += value.length) > limit) { reader.cancel(); throw new Error('cours trop volumineux'); }
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

export async function packLesson(lesson) {
  const bytes = new TextEncoder().encode(JSON.stringify(lesson));
  return toBase64(await pipe(bytes, new CompressionStream('deflate-raw'), LIMIT));
}
export async function unpackLesson(code) {
  if (typeof code !== 'string' || code.length > LIMIT) throw new Error('lien invalide');
  const bytes = await pipe(fromBase64(code), new DecompressionStream('deflate-raw'), LIMIT);
  return JSON.parse(new TextDecoder().decode(bytes));
}
