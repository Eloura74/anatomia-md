// Serveur d'Anatomia MD : une seule fonction, sans dependance.
// Comptes (Supabase) et abonnements (Stripe) sont DESACTIVES tant que les variables
// ACCOUNTS=1 / PAID_MODE=1 et leurs cles ne sont pas renseignees.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import plans from './plans.json' with { type: 'json' };

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const COOKIE = 'am_access';
const DAY = 86400;
const ORGAN_ID = /^[a-z]{2,20}$/;

export function settings(env) {
  const missing = names => names.filter(n => !env[n]);
  const accountKeys = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'SESSION_SECRET'];
  const paidKeys = ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PRICE_MONTHLY', 'APP_URL'];
  const secretOk = (env.SESSION_SECRET || '').length >= 32;
  const accounts = env.ACCOUNTS === '1' && !missing(accountKeys).length && secretOk;
  const paid = accounts && env.PAID_MODE === '1' && !missing(paidKeys).length;
  const problems = [];
  if (env.ACCOUNTS === '1' && !accounts) problems.push(`comptes inactifs, variables manquantes ou trop courtes : ${missing(accountKeys).join(', ') || 'SESSION_SECRET (32 caracteres minimum)'}`);
  if (env.PAID_MODE === '1' && !paid) problems.push(`offre payante inactive : ${accounts ? missing(paidKeys).join(', ') : 'les comptes doivent d\'abord fonctionner'}`);
  return { accounts, paid, problems };
}

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
});
const fail = (status, error) => json({ error }, status);

// ---------------- Cookie d'acces signe (aucune donnee sensible : offre et echeance)
const sign = (text, secret) => createHmac('sha256', secret).update(text).digest('base64url');
function same(a, b) {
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
const cookieOf = request => request.headers.get('cookie')?.split(/;\s*/).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
const setCookie = (value, maxAge) => `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.max(0, Math.floor(maxAge))}`;

// ---------------- Supabase
function supabase(env) {
  const base = env.SUPABASE_URL?.replace(/\/$/, '');
  const service = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` };
  async function call(url, options) {
    const response = await fetch(base + url, options);
    if (!response.ok) throw new Error(`supabase ${response.status} ${url.split('?')[0]}`);
    return response.status === 204 ? null : response.json().catch(() => null);
  }
  return {
    async user(token) {
      if (!token) return null;
      const response = await fetch(`${base}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${token}` } });
      return response.ok ? response.json() : null;
    },
    async profile(column, value) {
      const rows = await call(`/rest/v1/profiles?${column}=eq.${encodeURIComponent(value)}&select=id,plan,plan_until,stripe_customer_id&limit=1`, { headers: service });
      return rows?.[0] || null;
    },
    update: (id, fields) => call(`/rest/v1/profiles?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH', headers: { ...service, 'content-type': 'application/json', prefer: 'return=minimal' }, body: JSON.stringify(fields),
    }),
    async code(hash) {
      const rows = await call(`/rest/v1/access_codes?code_hash=eq.${hash}&active=is.true&select=label,expires_at&limit=1`, { headers: service });
      return rows?.[0] || null;
    },
    removeUser: id => call(`/auth/v1/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE', headers: service }),
  };
}

// Une offre reste ouverte trois jours apres l'echeance, le temps que Stripe confirme le renouvellement.
function planOf(profile, now = Date.now()) {
  if (profile?.plan !== 'pro') return 'free';
  return !profile.plan_until || Date.parse(profile.plan_until) + 3 * DAY * 1000 > now ? 'pro' : 'free';
}

// ---------------- Stripe
async function stripe(env, method, url, form) {
  const response = await fetch((env.STRIPE_API_BASE || 'https://api.stripe.com') + url, {
    method,
    headers: { authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, ...(form && { 'content-type': 'application/x-www-form-urlencoded' }) },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`stripe ${response.status} ${url} ${data?.error?.code || ''}`);
  return data;
}

export function verifyStripe(payload, header, secret, now = Date.now()) {
  const fields = String(header || '').split(',').map(p => p.split('='));
  const time = Number(fields.find(f => f[0] === 't')?.[1]);
  if (!time || Math.abs(now / 1000 - time) > 300) return false;
  const expected = createHmac('sha256', secret).update(`${time}.${payload}`).digest('hex');
  return fields.some(([k, v]) => k === 'v1' && v && same(v, expected));
}

const ACTIVE = new Set(['active', 'trialing', 'past_due']);
async function applySubscription(env, db, id) {
  // L'etat courant est relu chez Stripe : l'ordre d'arrivee des evenements est sans effet.
  const sub = await stripe(env, 'GET', `/v1/subscriptions/${encodeURIComponent(id)}`);
  const profile = sub.metadata?.user_id ? { id: sub.metadata.user_id } : await db.profile('stripe_customer_id', sub.customer);
  if (!profile) return;
  const end = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
  await db.update(profile.id, {
    plan: ACTIVE.has(sub.status) ? 'pro' : 'free',
    plan_until: end ? new Date(end * 1000).toISOString() : null,
    stripe_customer_id: sub.customer,
  });
}

// ---------------- Routes
const bearer = request => request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
export const hashCode = code => createHash('sha256').update(String(code).toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex');

async function organ(url, request, env, config) {
  const id = url.searchParams.get('id') || '';
  if (!ORGAN_ID.test(id)) return fail(400, 'organe inconnu');
  // Les organes gratuits sont des fichiers statiques : la fonction ne garde que les autres.
  if (plans.free_organs.includes(id)) return new Response(null, { status: 307, headers: { location: `/data/organ_${id}.bin` } });
  if (config.paid) {
    let access = readAccess(cookieOf(request), env.SESSION_SECRET);
    if (!access && bearer(request)) {
      const db = supabase(env);
      const user = await db.user(bearer(request));
      if (user && planOf(await db.profile('id', user.id)) === 'pro') access = { plan: 'pro' };
    }
    if (!access || access.plan === 'free') return fail(402, 'offre requise');
  }
  let bytes;
  try {
    bytes = await readFile(path.join(env.ORGANS_DIR || path.join(ROOT, 'assets', 'anatomy', 'organs'), `organ_${id}.bin`));
  } catch { return fail(404, 'organe inconnu'); }
  return new Response(bytes, { headers: {
    'content-type': 'application/octet-stream',
    'cache-control': config.paid ? 'private, max-age=3600' : 'public, max-age=86400',
  } });
}

export async function handle(request, env = process.env) {
  const url = new URL(request.url);
  const route = (url.searchParams.get('route') ?? url.pathname.replace(/^\/api\/?/, '')).replace(/\/$/, '');
  const config = settings(env);
  const method = request.method;
  try {
    if (route === 'config' && method === 'GET') {
      if (config.problems.length) console.warn(config.problems.join(' | '));
      return json({
        accounts: config.accounts,
        paid: config.paid,
        freeOrgans: plans.free_organs,
        contact: env.CONTACT_EMAIL || null,
        supabase: config.accounts ? { url: env.SUPABASE_URL.replace(/\/$/, ''), anonKey: env.SUPABASE_ANON_KEY } : null,
        prices: config.paid ? {
          monthly: env.PRICE_LABEL_MONTHLY || null,
          yearly: env.STRIPE_PRICE_YEARLY ? env.PRICE_LABEL_YEARLY || null : null,
        } : null,
      });
    }
    if (route === 'organ' && method === 'GET') return await organ(url, request, env, config);
    if (!config.accounts) return fail(404, 'indisponible');

    const db = supabase(env);
    if (route === 'stripe-webhook' && method === 'POST') {
      if (!config.paid) return fail(404, 'indisponible');
      const payload = await request.text();
      if (!verifyStripe(payload, request.headers.get('stripe-signature'), env.STRIPE_WEBHOOK_SECRET)) return fail(400, 'signature invalide');
      const event = JSON.parse(payload), object = event.data?.object || {};
      if (event.type === 'checkout.session.completed' && object.mode === 'subscription') {
        if (object.client_reference_id) await db.update(object.client_reference_id, { stripe_customer_id: object.customer });
        await applySubscription(env, db, object.subscription);
      } else if (/^customer\.subscription\.(created|updated|deleted)$/.test(event.type)) {
        await applySubscription(env, db, object.id);
      }
      return json({ received: true });
    }

    // Les requetes qui modifient quelque chose ne sont acceptees que depuis le site lui-meme.
    const origin = request.headers.get('origin');
    const own = env.APP_URL ? new URL(env.APP_URL).origin : url.origin;
    if (method !== 'GET' && origin && origin !== own) return fail(403, 'origine refusee');

    const secret = env.SESSION_SECRET;
    const current = readAccess(cookieOf(request), secret);
    const grant = (data, seconds) => ({ 'set-cookie': setCookie(makeAccess({ ...data, exp: Math.floor(Date.now() / 1000 + seconds) }, secret), seconds) });

    if (route === 'session' && method === 'GET') return json({ plan: current?.plan || 'free', label: current?.label || null });
    if (route === 'logout' && method === 'POST') return json({ plan: 'free' }, 200, { 'set-cookie': setCookie('', 0) });

    if (route === 'redeem' && method === 'POST') {
      if (!config.paid) return fail(404, 'indisponible');
      const { code } = await request.json().catch(() => ({}));
      if (String(code || '').replace(/[^A-Za-z0-9]/g, '').length < 10) return fail(400, 'code incomplet');
      const found = await db.code(hashCode(code));
      const left = found ? (found.expires_at ? Date.parse(found.expires_at) - Date.now() : Infinity) / 1000 : 0;
      if (left <= 0) return fail(404, 'code inconnu ou expire');
      // Acces limite a sept jours par saisie : un code desactive cesse vite de fonctionner.
      return json({ plan: 'school', label: found.label }, 200, grant({ plan: 'school', label: found.label }, Math.min(left, 7 * DAY)));
    }

    const user = await db.user(bearer(request));
    if (!user) return fail(401, 'connexion requise');
    const profile = await db.profile('id', user.id);

    if (route === 'session' && method === 'POST') {
      const plan = planOf(profile);
      if (plan === 'free' && current?.plan === 'school') return json({ plan: 'school', label: current.label });
      return json({ plan, until: profile?.plan_until || null }, 200, grant({ plan, sub: user.id }, DAY / 2));
    }
    if (route === 'checkout' && method === 'POST') {
      if (!config.paid) return fail(404, 'indisponible');
      if (planOf(profile) === 'pro') return fail(409, 'abonnement deja actif');
      const { interval } = await request.json().catch(() => ({}));
      const price = interval === 'yearly' ? env.STRIPE_PRICE_YEARLY : env.STRIPE_PRICE_MONTHLY;
      if (!price) return fail(400, 'formule inconnue');
      const app = env.APP_URL.replace(/\/$/, '');
      const session = await stripe(env, 'POST', '/v1/checkout/sessions', {
        mode: 'subscription', 'line_items[0][price]': price, 'line_items[0][quantity]': '1',
        client_reference_id: user.id, 'subscription_data[metadata][user_id]': user.id,
        ...(profile?.stripe_customer_id ? { customer: profile.stripe_customer_id } : { customer_email: user.email }),
        success_url: `${app}/?paiement=ok`, cancel_url: `${app}/?paiement=annule`, allow_promotion_codes: 'true',
      });
      return json({ url: session.url });
    }
    if (route === 'portal' && method === 'POST') {
      if (!config.paid || !profile?.stripe_customer_id) return fail(404, 'aucun abonnement');
      const portal = await stripe(env, 'POST', '/v1/billing_portal/sessions', { customer: profile.stripe_customer_id, return_url: env.APP_URL });
      return json({ url: portal.url });
    }
    if (route === 'account' && method === 'DELETE') {
      if (config.paid && planOf(profile) === 'pro') return fail(409, 'resiliez d\'abord l\'abonnement');
      await db.removeUser(user.id);
      return json({ deleted: true }, 200, { 'set-cookie': setCookie('', 0) });
    }
    return fail(404, 'route inconnue');
  } catch (error) {
    console.error(route, error.message);
    return fail(502, 'service momentanement indisponible');
  }
}
