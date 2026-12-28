import { native } from '../core/native.js';

// Comptes et offres. Rien n'apparait tant que le serveur ne declare pas ces fonctions.
const SESSION = 'anatomia.session';
const $ = id => document.getElementById(id);

function h(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(c => c != null && c !== false));
  return node;
}
const store = {
  get() { try { return JSON.parse(localStorage.getItem(SESSION)); } catch { return null; } },
  set(value) {
    try { value ? localStorage.setItem(SESSION, JSON.stringify(value)) : localStorage.removeItem(SESSION); } catch { /* session non memorisee */ }
  },
};
const MESSAGES = {
  invalid_credentials: 'E-mail ou mot de passe incorrect.',
  email_not_confirmed: 'Confirmez d’abord votre adresse avec le lien reçu par e-mail.',
  user_already_exists: 'Un compte existe déjà avec cette adresse.',
  weak_password: 'Mot de passe trop faible : au moins 8 caractères.',
  over_email_send_rate_limit: 'Trop d’e-mails envoyés. Réessayez plus tard.',
};

export async function createAccount({ toast, onPlan }) {
  const off = { config: { accounts: false, paid: false, contact: null }, plan: 'free', locked: () => false, open() {}, offers() {} };
  if (native || !location.protocol.startsWith('http') || document.getElementById('data-atlas')) return off;
  let config;
  try {
    const response = await fetch('api/config', { headers: { accept: 'application/json' } });
    if (!response.ok) return off;
    config = await response.json();
  } catch { return off; }
  if (!config.accounts) return { ...off, config };

  const dialog = $('account');
  const state = { plan: 'free', label: null, session: store.get() };

  async function auth(path, body, token, method = 'POST') {
    const response = await fetch(config.supabase.url + '/auth/v1/' + path, {
      method,
      headers: { apikey: config.supabase.anonKey, 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(MESSAGES[data.error_code || data.code] || 'La demande n’a pas abouti. Vérifiez vos informations.');
    return data;
  }
  function keep(data) {
    state.session = data?.access_token ? {
      access_token: data.access_token, refresh_token: data.refresh_token,
      expires_at: Date.now() / 1000 + Number(data.expires_in || 3600), email: data.user?.email || state.session?.email || '',
    } : null;
    store.set(state.session);
  }
  async function token() {
    const s = state.session;
    if (!s) return null;
    if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
    try { keep(await auth('token?grant_type=refresh_token', { refresh_token: s.refresh_token })); } catch { keep(null); }
    return state.session?.access_token || null;
  }
  async function api(route, { method = 'POST', body } = {}) {
    const bearer = await token();
    const response = await fetch('api/' + route, {
      method,
      headers: { 'content-type': 'application/json', ...(bearer && { authorization: `Bearer ${bearer}` }) },
      body: body && JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Service indisponible.');
    return data;
  }
  function setPlan(data) {
    state.plan = data.plan || 'free';
    state.label = data.label || null;
    $('account-label').textContent = state.plan === 'pro' ? 'Pro' : state.plan === 'school' ? 'Établissement' : state.session ? 'Compte' : 'Connexion';
    onPlan(state.plan);
  }
  async function refresh() {
    try { setPlan(await api('session', state.session ? {} : { method: 'GET' })); } catch { setPlan({ plan: 'free' }); }
  }

  // ---- Vues de la boite de dialogue
  function show(title, ...content) {
    dialog.replaceChildren(h('h3', { id: 'account-title', textContent: title }), ...content.filter(Boolean),
      h('form', { method: 'dialog' }, h('button', { textContent: 'Fermer' })));
    if (!dialog.open) dialog.showModal();
  }
  function form(fields, submit, action) {
    const error = h('p', { className: 'error', hidden: true });
    error.setAttribute('role', 'alert');
    const button = h('button', { className: 'primary', textContent: submit, type: 'submit' });
    const node = h('form', { className: 'fields' }, ...fields, error, button);
    node.onsubmit = async event => {
      event.preventDefault();
      button.disabled = true;
      error.hidden = true;
      try { await action(new FormData(node)); } catch (e) { error.textContent = e.message; error.hidden = false; }
      button.disabled = false;
    };
    return node;
  }
  const field = (label, props) => h('label', {}, label, h('input', { required: true, ...props }));
  const link = (textContent, onclick) => h('button', { type: 'button', className: 'link', textContent, onclick });

  function codeForm() {
    return form([field('Code établissement', { name: 'code', placeholder: 'XXXX-XXXX-XXXX', autocomplete: 'off' })], 'Activer le code', async data => {
      setPlan(await api('redeem', { body: { code: data.get('code') } }));
      dialog.close();
      toast(`Accès établissement activé : ${state.label}.`);
    });
  }
  function signIn() {
    show('Connexion',
      form([
        field('Adresse e-mail', { name: 'email', type: 'email', autocomplete: 'email' }),
        field('Mot de passe', { name: 'password', type: 'password', autocomplete: 'current-password' }),
      ], 'Se connecter', async data => {
        keep(await auth('token?grant_type=password', { email: data.get('email'), password: data.get('password') }));
        await refresh();
        open();
      }),
      h('div', { className: 'links' }, link('Créer un compte', signUp), link('Mot de passe oublié', forgot)),
      config.paid && h('hr'), config.paid && h('p', { textContent: 'Votre établissement vous a donné un code ? Aucun compte n’est nécessaire.' }), config.paid && codeForm());
  }
  function signUp() {
    const consent = h('label', { className: 'check' }, h('input', { type: 'checkbox', required: true }),
      h('span', {}, 'J’ai 15 ans ou plus, ou l’accord d’un parent, et j’ai lu la ',
        h('a', { href: 'confidentialite.html', target: '_blank', textContent: 'politique de confidentialité' }), '.'));
    show('Créer un compte',
      form([
        field('Adresse e-mail', { name: 'email', type: 'email', autocomplete: 'email' }),
        field('Mot de passe (8 caractères au moins)', { name: 'password', type: 'password', minLength: 8, autocomplete: 'new-password' }),
        consent,
      ], 'Créer mon compte', async data => {
        const back = encodeURIComponent(location.origin + location.pathname);
        const result = await auth(`signup?redirect_to=${back}`, { email: data.get('email'), password: data.get('password') });
        if (result.access_token) { keep(result); await refresh(); return open(); }
        show('Vérifiez votre boîte e-mail', h('p', { textContent: `Un lien de confirmation a été envoyé à ${data.get('email')}. Cliquez dessus pour activer le compte.` }));
      }),
      h('div', { className: 'links' }, link('J’ai déjà un compte', signIn)));
  }
  function forgot() {
    show('Mot de passe oublié',
      form([field('Adresse e-mail', { name: 'email', type: 'email', autocomplete: 'email' })], 'Envoyer le lien', async data => {
        const back = encodeURIComponent(location.origin + location.pathname);
        await auth(`recover?redirect_to=${back}`, { email: data.get('email') });
        show('Vérifiez votre boîte e-mail', h('p', { textContent: 'Si un compte existe à cette adresse, un lien de réinitialisation vient de partir.' }));
      }),
      h('div', { className: 'links' }, link('Retour', signIn)));
  }
  function newPassword() {
    show('Choisir un nouveau mot de passe',
      form([field('Nouveau mot de passe', { name: 'password', type: 'password', minLength: 8, autocomplete: 'new-password' })], 'Enregistrer', async data => {
        await auth('user', { password: data.get('password') }, await token(), 'PUT');
        dialog.close();
        toast('Mot de passe modifié.');
      }));
  }

  function offers() {
    const subscribe = interval => async event => {
      if (!state.session) return signUp();
      event.target.disabled = true;
      try { location.href = (await api('checkout', { body: { interval } })).url; }
      catch (e) { toast(e.message); event.target.disabled = false; }
    };
    const plan = (name, price, items, ...actions) => h('div', { className: 'plan' },
      h('b', { textContent: name }), price && h('span', { className: 'price', textContent: price }),
      h('ul', {}, ...items.map(textContent => h('li', { textContent }))), ...actions.filter(Boolean));
    show('Offres',
      h('p', { textContent: 'Le corps entier reste gratuit, pour tout le monde.' }),
      h('div', { className: 'plans' },
        plan('Découverte', 'Gratuit', ['Corps entier, coupes et vues éclatées', 'Visites guidées et exercices', 'Organes : cœur, cerveau, reins']),
        plan('Pro', config.prices?.monthly || '', ['Tous les organes détaillés', 'Tous les exercices par organe'],
          h('button', { className: 'primary', textContent: 'S’abonner au mois', onclick: subscribe('monthly') }),
          config.prices?.yearly && h('button', { textContent: `À l’année — ${config.prices.yearly}`, onclick: subscribe('yearly') })),
        plan('Établissement', 'Sur devis', ['Accès Pro pour une classe ou une promotion', 'Un code à saisir, sans compte élève'],
          config.contact && h('button', { textContent: 'Nous contacter', onclick: () => { location.href = `mailto:${config.contact}?subject=Licence%20établissement%20Anatomia%20MD`; } }))),
      h('hr'), codeForm());
  }

  function open() {
    if (!state.session) return signIn();
    const manage = async () => { try { location.href = (await api('portal')).url; } catch (e) { toast(e.message); } };
    const signOut = async () => {
      try { await auth('logout', null, await token()); } catch { /* session deja close */ }
      keep(null);
      await api('logout').catch(() => {});
      setPlan({ plan: 'free' });
      signIn();
    };
    const remove = h('button', { type: 'button', className: 'link', textContent: 'Supprimer mon compte' });
    remove.onclick = async () => {
      if (remove.dataset.sure !== '1') { remove.dataset.sure = '1'; remove.textContent = 'Confirmer la suppression définitive'; return; }
      try {
        await api('account', { method: 'DELETE' });
        keep(null);
        setPlan({ plan: 'free' });
        dialog.close();
        toast('Compte supprimé.');
      } catch (e) { toast(e.message); }
    };
    const names = { free: 'Découverte (gratuit)', pro: 'Pro', school: 'Établissement' };
    show('Mon compte',
      h('p', { textContent: state.session.email }),
      config.paid && h('p', { textContent: `Offre : ${names[state.plan]}${state.label ? ` — ${state.label}` : ''}` }),
      h('div', { className: 'row' },
        config.paid && state.plan === 'free' && h('button', { className: 'primary', textContent: 'Voir les offres', onclick: offers }),
        config.paid && state.plan === 'pro' && h('button', { textContent: 'Gérer l’abonnement', onclick: manage }),
        h('button', { textContent: 'Se déconnecter', onclick: signOut })),
      remove);
  }

  // Retour depuis un lien recu par e-mail (confirmation ou nouveau mot de passe).
  const hash = new URLSearchParams(location.hash.slice(1));
  const returning = hash.get('access_token') ? hash.get('type') : null;
  if (hash.get('access_token')) {
    keep({ access_token: hash.get('access_token'), refresh_token: hash.get('refresh_token'), expires_in: hash.get('expires_in') });
    history.replaceState(null, '', location.pathname);
    try {
      const user = await auth('user', null, state.session.access_token, 'GET');
      state.session.email = user.email;
      store.set(state.session);
    } catch { keep(null); }
  }
  $('btn-account').hidden = window.self !== window.top;
  $('btn-account').onclick = open;
  await refresh();
  if (returning === 'recovery') newPassword();
  else if (returning) toast('Adresse confirmée.');
  const payment = new URLSearchParams(location.search).get('paiement');
  if (payment === 'ok') {
    toast('Paiement reçu. L’accès s’active dans quelques instants.');
    setTimeout(refresh, 4000);
  }

  return {
    config,
    get plan() { return state.plan; },
    locked: organ => config.paid && state.plan === 'free' && !config.freeOrgans.includes(organ),
    open, offers,
  };
}
