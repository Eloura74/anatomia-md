# Architecture

Pas de cadriciel : modules JavaScript, three.js, esbuild. Le site est statique ; une seule fonction serveur.

## Flux

    content/lexique ─┐
    assets/anatomy ──┼─ scripts/build.mjs ─┬─ public/        site déployé (Vercel)
    web/src ─────────┘                     └─ dist/offline/  un fichier HTML autonome (installateur)

    navigateur ── /api/* ── api/index.mjs ── server/app.mjs ── server/lib/*

## web/src

| Dossier | Rôle | Dépend de |
|---|---|---|
| `core/` | état partagé, DOM, textes, stockage, messages | rien |
| `data/` | chargement (réseau ou données intégrées au fichier hors ligne) | core |
| `engine/` | 3D : vue, matériaux, caméra, étiquettes, boussole, projections | three |
| `engine/holo/` | rendus holographique et rayons X (shaders, projecteur) | three |
| `body/` | mode « corps entier » : visibilité, sélection, recherche, visites, exercices | core, engine |
| `organs/` | mode « organes en détail » | core, engine |
| `features/` | fonctions transversales, une par fichier | body, organs |
| `partials/` | fragments HTML assemblés par `<!-- include: … -->` | |
| `styles/` | une feuille par zone ; `index.css` fixe l'ordre | |
| `pwa/` | installation et usage hors ligne | |

`main.js` est le seul endroit qui assemble le tout : charger les données, créer les vues, brancher les fonctions.

## Règles

- **État du corps entier** : `state` (`core/app.js`). Après une modification, appeler `refresh()`
  (`body/visibility.js`).
- **Objets partagés** (`app.viewer`, `app.studio`, `app.prefs`…) : remplis par `main.js`.
- **Deux vues 3D** : `Viewer` (corps) et `StudioViewer` (organes), qui en hérite. Une fonction d'affichage doit
  marcher dans les deux, ou le dire.
- **Rendu à la demande** : après tout changement visuel, `viewer.invalidate()`. L'animation continue (30 images
  par seconde) ne tourne que pour les rendus holographiques, en qualité élevée et sans réduction des animations.
- **CSP stricte** : aucune ressource externe, aucun script en ligne sur le site. Polices et bibliothèques sont
  servies par le site.
- **Données reçues** (lien, fichier de cours importé, stockage local) : à assainir avant usage
  (`features/lesson-format.js`), et à écrire dans la page avec `textContent`.
- **Contenu médical** : jamais écrit dans le code. Les textes et les noms viennent de `content/lexique/`, avec
  leur source.

## Serveur

`server/app.mjs` ne contient que les routes. `server/lib/` : réglages, HTTP, droits d'accès, Supabase, Stripe.
`server/plans.json` liste les organes gratuits. Les organes payants ne sont pas copiés dans `public/` : la fonction
les lit dans `assets/anatomy/organs/`.

## Stockage dans le navigateur

| Clé | Contenu |
|---|---|
| `anatomia.prefs` | apparence, rendu, taille du texte, qualité |
| `anatomia.intro` | accueil déjà vu |
| `anatomia.session` | session de compte (si les comptes sont activés) |
| `anatomia.notes` | notes et favoris |
| `anatomia.revision` | structures à revoir |
| `anatomia.lessons` | cours composés |

Rien de tout cela n'est envoyé à un serveur. Un changement de navigateur ou d'appareil ne les emporte pas :
les cours s'exportent en fichier.
