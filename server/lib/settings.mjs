// Fonctions actives selon les variables d'environnement : rien n'est active par defaut.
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
