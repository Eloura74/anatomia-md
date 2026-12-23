// Simulateur minimal de Supabase et de Stripe, pour essayer les comptes sans compte reel.
import http from 'node:http';
import { createHash } from 'node:crypto';

export function createMock() {
  const users = new Map(), tokens = new Map(), profiles = new Map(), codes = new Map(), subscriptions = new Map(), calls = [];
  let next = 0;
  const addUser = (email, password, plan = 'free') => {
    const id = `00000000-0000-0000-0000-${String(++next).padStart(12, '0')}`;
    users.set(email, { id, email, password });
    profiles.set(id, { id, plan, plan_until: null, stripe_customer_id: null });
    return id;
  };
  const session = user => {
    const token = `jwt-${++next}`;
    tokens.set(token, user);
    return { access_token: token, refresh_token: `r-${token}`, expires_in: 3600, user: { id: user.id, email: user.email } };
  };
  const addCode = (code, label, expires_at = null) =>
    codes.set(createHash('sha256').update(code.replace(/[^A-Z0-9]/g, '')).digest('hex'), { label, expires_at });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://mock');
    let body = '';
    for await (const c of req) body += c;
    calls.push(`${req.method} ${url.pathname}`);
    const send = (status, data) => {
      res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' });
      res.end(data === null ? '' : JSON.stringify(data));
    };
    if (req.method === 'OPTIONS') return send(204, null);
    const user = tokens.get(req.headers.authorization?.slice(7));
    const eq = name => url.searchParams.get(name)?.replace(/^eq\./, '');
    if (url.pathname === '/auth/v1/token') {
      const data = JSON.parse(body);
      const found = users.get(data.email);
      return found && found.password === data.password ? send(200, session(found)) : send(400, { error_code: 'invalid_credentials' });
    }
    if (url.pathname === '/auth/v1/signup') {
      const data = JSON.parse(body);
      if (users.has(data.email)) return send(422, { error_code: 'user_already_exists' });
      addUser(data.email, data.password);
      return send(200, { id: users.get(data.email).id, email: data.email });
    }
    if (url.pathname === '/auth/v1/user') return user ? send(200, { id: user.id, email: user.email }) : send(401, {});
    if (url.pathname === '/auth/v1/logout' || url.pathname === '/auth/v1/recover') return send(200, {});
    if (url.pathname.startsWith('/auth/v1/admin/users/')) {
      const id = url.pathname.split('/').pop();
      profiles.delete(id);
      for (const [email, u] of users) if (u.id === id) users.delete(email);
      return send(200, {});
    }
    if (url.pathname === '/rest/v1/profiles') {
      if (req.headers.apikey !== 'service-key') return send(401, {});
      if (req.method === 'PATCH') { Object.assign(profiles.get(eq('id')) || {}, JSON.parse(body)); return send(204, null); }
      const column = url.searchParams.has('id') ? 'id' : 'stripe_customer_id';
      return send(200, [...profiles.values()].filter(p => p[column] === eq(column)));
    }
    if (url.pathname === '/rest/v1/access_codes') {
      const found = codes.get(eq('code_hash'));
      return send(200, found ? [found] : []);
    }
    if (url.pathname === '/v1/checkout/sessions') {
      mock.lastCheckout = Object.fromEntries(new URLSearchParams(body));
      return send(200, { url: 'https://checkout.stripe.test/session' });
    }
    if (url.pathname === '/v1/billing_portal/sessions') return send(200, { url: 'https://billing.stripe.test/portal' });
    if (url.pathname.startsWith('/v1/subscriptions/')) {
      const sub = subscriptions.get(url.pathname.split('/').pop());
      return sub ? send(200, sub) : send(404, {});
    }
    send(404, {});
  });

  const mock = { server, users, profiles, subscriptions, calls, addUser, addCode, session };
  mock.listen = () => new Promise(done => server.listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${server.address().port}`)));
  return mock;
}

export const testEnv = (url, extra = {}) => ({
  ACCOUNTS: '1', PAID_MODE: '1', SUPABASE_URL: url, SUPABASE_ANON_KEY: 'anon-key', SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  SESSION_SECRET: 'secret-de-test-assez-long-0123456789', STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_test',
  STRIPE_PRICE_MONTHLY: 'price_m', STRIPE_PRICE_YEARLY: 'price_y', PRICE_LABEL_MONTHLY: '2,99 € / mois', PRICE_LABEL_YEARLY: '19 € / an',
  APP_URL: 'https://atlas.test', STRIPE_API_BASE: url, CONTACT_EMAIL: 'contact@atlas.test', ...extra,
});
