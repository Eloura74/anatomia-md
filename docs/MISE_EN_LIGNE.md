# Mise en ligne et activation des offres

## 1. Site gratuit (maintenant)
Vercel → Add New → Project → importer `anatomia-md`. Preset « Other », racine `./` (les commandes viennent de
`vercel.json`), **aucune variable d'environnement** → Deploy. Tous les organes sont alors libres et aucun bouton de
compte n'apparaît. Chaque envoi sur la branche `main` redéploie ce seul projet ; les autres branches donnent un
aperçu.

L'offre gratuite de Vercel (Hobby) est réservée à un usage **non commercial** (vercel.com/legal/terms).
Passer en Pro avant de vendre ou de faire payer un établissement.

## 2. Avant de proposer l'application à un établissement
1. Faire relire les noms (`relecture_noms.csv`) et les fiches par un anatomiste.
2. Essayer sur les machines réelles de l'établissement.
3. Compléter les champs « à compléter » de `web/src/static/mentions.html` et `confidentialite.html`, reconstruire,
   et faire relire ces pages (un établissement demandera aussi un contrat de sous-traitance RGPD s'il y a des comptes).
4. Définir `CONTACT_EMAIL` dans Vercel pour recevoir les signalements d'erreur.

## 3. Activer les comptes (mode test d'abord)
1. Créer un projet Supabase **neuf et dédié**, région européenne.
2. Exécuter `supabase/schema.sql` dans l'éditeur SQL.
3. Authentication → URL Configuration : mettre l'adresse du site dans « Site URL » et « Redirect URLs ».
   Configurer un envoi d'e-mails (SMTP) : celui fourni par défaut est très limité.
4. Variables Vercel : `ACCOUNTS=1`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
   `SESSION_SECRET` (32 caractères aléatoires au minimum), `APP_URL` (adresse du site, sans chemin).
5. Redéployer.

## 4. Activer l'offre payante
1. Stripe, en **mode test** : créer un produit avec un prix mensuel (et annuel).
2. Webhook vers `<adresse>/api/stripe-webhook`, événements `checkout.session.completed` et
   `customer.subscription.created`, `.updated`, `.deleted`.
3. Activer le portail client (résiliation).
4. Variables : `PAID_MODE=1`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MONTHLY`,
   `STRIPE_PRICE_YEARLY`, `PRICE_LABEL_MONTHLY`, `PRICE_LABEL_YEARLY` (texte affiché, ex. « 2,99 € / mois »).
5. Faire un achat et une résiliation avec une carte de test avant de passer en mode réel.

Ne jamais mettre ces clés dans le code ni dans le dépôt.

## Licence établissement (sans compte élève)
Dans l'éditeur SQL de Supabase : `select public.create_access_code('Lycée Exemple 2027', 365);`
Le code s'affiche une seule fois. Les élèves le saisissent ; aucune donnée personnelle n'est demandée.
Désactiver : `update public.access_codes set active = false where label = '…';` (effet sous 7 jours).

## Gratuit et payant
La liste des organes gratuits est dans `server/plans.json` (actuellement cœur, cerveau, reins), à reconstruire après
modification. Le corps entier reste gratuit. Cette séparation est une offre commerciale, pas une protection des
modèles : ils sont sous licences libres et le dépôt les contient.
