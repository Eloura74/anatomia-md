import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { handle, readAccess, makeAccess } from '../../server/app.mjs';
import { createMock, testEnv } from './mock.mjs';

let mock, env, url;
before(async () => { mock = createMock(); url = await mock.listen(); env = testEnv(url); });
after(() => mock.server.close());

const SITE = 'https://atlas.test';
const call = (path, { method = 'GET', token, cookie, body, headers = {}, e = env } = {}) => handle(new Request(SITE + '/api/' + path, {
  method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  headers: { ...(token && { authorization: `Bearer ${token}` }), ...(cookie && { cookie }), ...headers },
}), e);
const login = (email, plan) => { mock.addUser(email, 'motdepasse', plan); return mock.session(mock.users.get(email)).access_token; };
const cookieOf = response => response.headers.get('set-cookie')?.split(';')[0];

test('sans variables : ni comptes ni paiement, et tous les organes sont servis', async () => {
  const config = await (await call('config', { e: {} })).json();
  assert.deepEqual([config.accounts, config.paid, config.supabase, config.prices], [false, false, null, null]);
  const organ = await call('organ?id=foie', { e: {} });
  assert.equal(organ.status, 200);
  assert.ok((await organ.arrayBuffer()).byteLength > 100_000);
  assert.match(organ.headers.get('cache-control'), /public/);
  for (const path of ['session', 'redeem', 'checkout']) assert.equal((await call(path, { method: 'POST', e: {} })).status, 404);
});

test('variables incompletes : la fonction reste desactivee', async () => {
  const half = await (await call('config', { e: { ...env, SESSION_SECRET: 'court' } })).json();
  assert.equal(half.accounts, false);
  const noStripe = await (await call('config', { e: { ...env, STRIPE_SECRET_KEY: '' } })).json();
  assert.deepEqual([noStripe.accounts, noStripe.paid], [true, false]);
});

test('la configuration publique ne contient aucun secret', async () => {
  const text = await (await call('config')).text();
  for (const key of ['SUPABASE_SERVICE_ROLE_KEY', 'SESSION_SECRET', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET']) assert.ok(!text.includes(env[key]), key);
});

test('organe reserve : refuse sans abonnement, servi avec', async () => {
  assert.equal((await call('organ?id=foie')).status, 402);
  assert.equal((await call('organ?id=foie', { token: login('libre@test.fr', 'free') })).status, 402);
  const ok = await call('organ?id=foie', { token: login('pro@test.fr', 'pro') });
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('cache-control'), /private/);
  const free = await call('organ?id=coeur');
  assert.deepEqual([free.status, free.headers.get('location')], [307, '/data/organ_coeur.bin']);
});

test('identifiant d organe : aucune traversee de dossier', async () => {
  for (const id of ['../../server/app', '..%2F..%2Fpackage', 'foie.bin', '']) assert.equal((await call('organ?id=' + id)).status, 400);
  assert.equal((await call('organ?id=inconnu', { token: login('pro2@test.fr', 'pro') })).status, 404);
});

test('session : cookie signe, infalsifiable et limite dans le temps', async () => {
  const response = await call('session', { method: 'POST', token: login('pro3@test.fr', 'pro') });
  assert.equal((await response.json()).plan, 'pro');
  const set = response.headers.get('set-cookie');
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Lax']) assert.ok(set.includes(flag), flag);
  assert.equal((await call('organ?id=foie', { cookie: cookieOf(response) })).status, 200);
  const forged = `am_access=${Buffer.from('{"plan":"pro","exp":9999999999}').toString('base64url')}.fausse`;
  assert.equal((await call('organ?id=foie', { cookie: forged })).status, 402);
  const old = makeAccess({ plan: 'pro', exp: 10 }, env.SESSION_SECRET);
  assert.equal(readAccess(old, env.SESSION_SECRET), null);
});

test('abonnement expire depuis plus de trois jours : retour a l offre gratuite', async () => {
  const token = login('ancien@test.fr', 'pro');
  mock.profiles.get(mock.users.get('ancien@test.fr').id).plan_until = new Date(Date.now() - 5 * 86400e3).toISOString();
  assert.equal((await (await call('session', { method: 'POST', token })).json()).plan, 'free');
});

test('code etablissement : ouvre l acces sans compte, refuse les codes faux ou expires', async () => {
  mock.addCode('ABCD-EFGH-JKLM', 'Lycée Test');
  mock.addCode('PERI-MEPE-RIME', 'Ancien', new Date(Date.now() - 1000).toISOString());
  const good = await call('redeem', { method: 'POST', body: { code: 'abcd efgh jklm' } });
  assert.deepEqual(await good.json(), { plan: 'school', label: 'Lycée Test' });
  assert.equal((await call('organ?id=foie', { cookie: cookieOf(good) })).status, 200);
  for (const code of ['ZZZZ-ZZZZ-ZZZZ', 'PERI-MEPE-RIME']) assert.equal((await call('redeem', { method: 'POST', body: { code } })).status, 404);
  assert.equal((await call('redeem', { method: 'POST', body: { code: 'abc' } })).status, 400);
});

test('requete venant d un autre site : refusee', async () => {
  const response = await call('checkout', { method: 'POST', token: login('o@test.fr'), headers: { origin: 'https://pirate.test' } });
  assert.equal(response.status, 403);
});

test('paiement : la session Stripe porte l identifiant du compte, choisi par le serveur', async () => {
  const token = login('acheteur@test.fr');
  const id = mock.users.get('acheteur@test.fr').id;
  const response = await call('checkout', { method: 'POST', token, body: { interval: 'yearly', price: 'price_pirate' } });
  assert.match((await response.json()).url, /^https:\/\/checkout/);
  assert.equal(mock.lastCheckout.client_reference_id, id);
  assert.equal(mock.lastCheckout['line_items[0][price]'], 'price_y');
  assert.equal(mock.lastCheckout.success_url, 'https://atlas.test/?paiement=ok');
});

const event = (type, object, secret = env.STRIPE_WEBHOOK_SECRET, time = Math.floor(Date.now() / 1000)) => {
  const body = JSON.stringify({ type, data: { object } });
  const signature = `t=${time},v1=${createHmac('sha256', secret).update(`${time}.${body}`).digest('hex')}`;
  return call('stripe-webhook', { method: 'POST', body, headers: { 'stripe-signature': signature } });
};

test('webhook Stripe : signature exigee, abonnement ouvert puis ferme', async () => {
  const token = login('abonne@test.fr');
  const id = mock.users.get('abonne@test.fr').id;
  const end = Math.floor(Date.now() / 1000) + 30 * 86400;
  mock.subscriptions.set('sub_1', { id: 'sub_1', status: 'active', customer: 'cus_1', metadata: { user_id: id }, items: { data: [{ current_period_end: end }] } });
  const checkout = { mode: 'subscription', client_reference_id: id, customer: 'cus_1', subscription: 'sub_1' };
  assert.equal((await event('checkout.session.completed', checkout, 'whsec_faux')).status, 400);
  assert.equal((await event('checkout.session.completed', checkout, env.STRIPE_WEBHOOK_SECRET, 1000)).status, 400);
  assert.equal(mock.profiles.get(id).plan, 'free');
  assert.equal((await event('checkout.session.completed', checkout)).status, 200);
  assert.equal(mock.profiles.get(id).plan, 'pro');
  assert.equal((await call('portal', { method: 'POST', token })).status, 200);
  // Tant que l'abonnement court, le compte ne peut pas etre supprime.
  assert.equal((await call('account', { method: 'DELETE', token })).status, 409);
  mock.subscriptions.get('sub_1').status = 'canceled';
  assert.equal((await event('customer.subscription.deleted', { id: 'sub_1' })).status, 200);
  assert.equal(mock.profiles.get(id).plan, 'free');
  assert.equal((await call('account', { method: 'DELETE', token })).status, 200);
  assert.equal(mock.profiles.has(id), false);
});

test('sans jeton valide : connexion requise', async () => {
  for (const [path, method] of [['session', 'POST'], ['checkout', 'POST'], ['portal', 'POST'], ['account', 'DELETE']]) {
    assert.equal((await call(path, { method, token: 'jeton-faux' })).status, 401, path);
  }
});
