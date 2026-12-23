// Abonnements (API Stripe) et verification de la signature des notifications.
import { createHmac } from 'node:crypto';
import { same } from './access.mjs';

export async function stripe(env, method, url, form) {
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
export async function applySubscription(env, db, id) {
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
