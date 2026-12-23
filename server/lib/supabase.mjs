// Comptes, profils et codes d'etablissement (API REST de Supabase).
import { DAY } from './access.mjs';

export function supabase(env) {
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
export function planOf(profile, now = Date.now()) {
  if (profile?.plan !== 'pro') return 'free';
  return !profile.plan_until || Date.parse(profile.plan_until) + 3 * DAY * 1000 > now ? 'pro' : 'free';
}
