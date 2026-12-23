// Serveur d'Anatomia MD : une seule fonction, sans dependance. Ce fichier ne contient que les routes.
// Comptes (Supabase) et abonnements (Stripe) sont DESACTIVES tant que les variables
// ACCOUNTS=1 / PAID_MODE=1 et leurs cles ne sont pas renseignees.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import plans from './plans.json' with { type: 'json' };
import { settings } from './lib/settings.mjs';
import { json, fail, bearer } from './lib/http.mjs';
import { DAY, makeAccess, readAccess, cookieOf, setCookie, hashCode } from './lib/access.mjs';
import { supabase, planOf } from './lib/supabase.mjs';
import { stripe, applySubscription, verifyStripe } from './lib/stripe.mjs';

export { settings, makeAccess, readAccess, hashCode, verifyStripe };

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ORGAN_ID = /^[a-z]{2,20}$/;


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
