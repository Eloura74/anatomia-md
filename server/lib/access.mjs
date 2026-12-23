// Cookie d'acces signe et empreinte des codes d'etablissement.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE = 'am_access';
export const DAY = 86400;

export const sign = (text, secret) => createHmac('sha256', secret).update(text).digest('base64url');
export function same(a, b) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export function makeAccess(data, secret) {
  const body = Buffer.from(JSON.stringify(data)).toString('base64url');
  return `${body}.${sign(body, secret)}`;
}
export function readAccess(token, secret, now = Date.now()) {
  const [body, signature] = String(token || '').split('.');
  if (!body || !signature || !secret || !same(signature, sign(body, secret))) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString());
    return data.exp > now / 1000 ? data : null;
  } catch { return null; }
}
export const cookieOf = request => request.headers.get('cookie')?.split(/;\s*/).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
export const setCookie = (value, maxAge) => `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.max(0, Math.floor(maxAge))}`;
export const hashCode = code => createHash('sha256').update(String(code).toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex');
