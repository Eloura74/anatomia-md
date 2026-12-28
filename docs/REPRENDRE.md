# Reprendre le projet

## Essayer

    npm ci
    npm run dev                         # http://localhost:8765
    npm test                            # serveur et contenu, sans navigateur
    npm run build && npm run test:e2e   # parcours complets dans Chromium

Les essais de navigateur demandent Playwright, volontairement absent de `package.json` pour ne pas alourdir la
construction en ligne :

    npm install --no-save playwright && npx playwright install chromium

Ils sont lents sans carte graphique (plusieurs minutes par fichier).

Les essais de réalité virtuelle demandent en plus un casque simulé, sinon ils sont sautés :

    npm install --no-save iwer

## Classe en direct

    npm run build
    npm run classe      # affiche l'adresse du professeur ; les élèves passent par le QR code

Sous Windows : double-clic sur « Classe en direct.cmd ». Tous les appareils sur le même réseau.

L'examen noté s'appuie sur ce serveur : logique dans `shared/exam.mjs`, essai complet dans `tests/e2e/examen.test.mjs`
(`CAPTURES=<dossier>` enregistre les écrans).

## Application Windows

    npm run build
    cd desktop && npm ci
    npm start           # essai sans installer
    npm run dist        # installateur dans dist/desktop/ (demande NSIS : makensis)

Sur GitHub, l'envoi de la branche `v3` construit l'installateur, l'installe, ouvre l'application et la désinstalle
(onglet Actions ; l'installateur est joint à l'exécution pendant 30 jours).

## Applications Android et iPhone

Le dossier `mobile/` emballe le site avec Capacitor ; `android/` et `ios/` sont fabriqués à chaque fois, on n'y modifie rien.

    npm run build
    cd mobile && npm ci           # Node 24
    node prepare.mjs android      # puis ./gradlew assembleRelease dans android/ (Java 21, Android SDK)
    node prepare.mjs ios          # sur un Mac, puis Xcode

Sur GitHub, l'envoi de `v3` les construit et les essaie (émulateur Android, simulateur iPhone). Les paquets joints à
l'exécution ne sont pas signés : `mobile/signer.sh` signe l'Android avec la clé de l'auteur, jamais rangée dans le dépôt.
Pour récupérer paquets et captures par git : pousser une branche `essai-mobile/<nom>` ; elle dépose le tout dans
`remise-mobile/<numéro>`. Effacer les deux branches ensuite. Y joindre `dist/voice` (git add -f) pour les voix complètes.

Ce qui est propre au téléphone : `core/native.js` (pont), `core/save.js` (enregistrer et partager), `features/native.js`
(bouton retour, pages annexes).

## Publier

- `main` : le site public. Chaque envoi le redéploie.
- Toute autre branche : un aperçu Vercel à part, à essayer avant de fusionner dans `main`.

## Recettes

**Une commande dans la palette (Ctrl + K)**

    import { addCommands } from './commands.js';
    addCommands(() => [{ group: 'Outil', title: 'Ma fonction', keywords: 'synonymes', run: () => {} }]);

**Une fonction** : un fichier dans `web/src/features/` qui exporte `bindX()`, appelé dans `bindUi()` (`main.js`).
Son HTML va dans `partials/`, son style dans `styles/features.css`, son essai dans `tests/e2e/`.

**Un rendu 3D** : son nom dans `RENDERS` (`features/render-mode.js`), ses matériaux dans `engine/holo/`, le choix
du matériau dans `materialFor()` (`engine/viewer.js`), un bouton dans les réglages (`partials/dialogs.html`).
Dans un shader, ne jamais normaliser un vecteur qui peut être nul : un seul pixel invalide noircit toute l'image
à cause du halo (voir `unit()` dans `engine/holo/materials.js`).

**Un thème** : `styles/themes.css`. **Un fond de scène** : `engine/stages.js`.

**Vérifier qu'aucune structure n'est sans texte** : `tests/e2e/couverture.test.mjs` ouvre tous les noms et toutes les
pièces d'organe.

**Une fiche d'anatomie** : `content/lexique/anatomie_fr.txt` (format en tête de fichier), avec sa section OpenStax
(`>`) ou son terme Uberon (`U`). Puis `npm test` et `npm run build`.

**Un texte, un nom ou une visite** : modifier `content/lexique/`, puis `npm run sync:unreal` et `npm test`.
Citer la source ; ne rien présenter comme relu tant qu'un professionnel ne l'a pas fait.

**Une étape du tutoriel** : son texte dans `content/lexique/tutoriel_fr.txt`, son geste dans `features/tutorial/steps.js`. Une nouvelle
fonction visible mérite son étape.

**Un parcours** : `content/lexique/parcours_fr.txt` ; la construction échoue si une structure n'existe pas.

**La voix** : un terme mal prononcé se corrige dans `content/lexique/prononciation_fr.tsv`. Après avoir changé un texte lu (visite, animation, fiche), refaire les enregistrements (commandes en tête
de `scripts/voice/record.py`). `npm test` signale une phase d'animation sans son.

**Un mouvement articulaire** : `features/physiology/motion.js` (`JOINTS` : axe, os mobiles, muscles et leur rôle) et
son texte dans `content/lexique/physiologie_fr.txt`.

**Un cas clinique** : `features/physiology/cases.js` (`CASES`). `update(T, clock)` doit dessiner l'instant T sans mémoire :
la frise va dans les deux sens. `track()` donne une valeur entre des repères, `Patch` peint une zone, `Warp` déforme les
pièces et les rend intactes. `poses` et `camera` règlent la caméra, `cut` la coupe. Les pièces et couleurs de base sont dans
`scenarios.js`, le texte et sa source dans `physiologie_fr.txt`. `tests/e2e/cliniques.test.mjs` contrôle l'absence de saut.

**Un voyage** : `features/physiology/journeys.js`. Une étape = une ligne de points pris sur les pièces (`through`, `chain`), un cadre et une
direction de vue. Passage sans structure : `dotted: true`, et l'étiquette dit ce qui manque. Contrôle : `tests/e2e/immersif.test.mjs`.

**« Comprendre » et questions d'un cas** : dans `physiologie_fr.txt`, `* Titre | texte` et `? question | juste | faux | faux | instant | explication`.

**Une route serveur** : `server/app.mjs`, la logique dans `server/lib/`, un essai dans `tests/unit/`.

**Les modèles 3D** (rarement) :

    node scripts/data/build_meshes.mjs <stl BodyParts3D 3.0> <meta.json> assets/anatomy/body
    node scripts/data/build_organs.mjs <3d-vh-m-united.glb> content/lexique/organes_fr.tsv assets/anatomy/organs
    node scripts/data/build_female.mjs <3d-vh-f-united.glb> <every_body_female_v0.4.glb> <human-atlas/public/models> content/lexique/organes_fr.tsv assets/anatomy/female

Les trois sources du corps féminin, leurs versions et leurs empreintes sont dans `ASSET_LICENSES.md`. Ces dépôts
tiers ne sont que des données : ne pas exécuter leurs scripts.

`meta.json` vient de `scripts/data/export_names.cpp` ; les vignettes de `scripts/data/thumbs.py`.

**L'ancien installateur** (page autonome ouverte dans Edge, remplacé par l'application de `desktop/`) :

    makensis -DSOURCE=$PWD/dist/offline -DOUT=$PWD/dist/AnatomiaMD_Installateur.exe -DVERSION=2.0 web/installer/AnatomiaMD.nsi

## Règles à ne pas perdre

- Ne jamais présenter une fonction simulée comme fonctionnelle, ni annoncer une fluidité non mesurée.
- Ne jamais inventer une donnée médicale, une référence ou une structure anatomique.
- Aucun modèle sans provenance et licence connues (`docs/ASSET_LICENSES.md`).
- Aucune validation par un professionnel ne doit être simulée ; aucun usage clinique n'est revendiqué.
- Pas de télémétrie sans consentement ; aucune donnée médicale envoyée à un service externe.
- Dire si une animation est illustrative.
- Projet indépendant : ne toucher à aucun autre projet, compte, base ou secret.
- Priorités : exactitude, fiabilité, qualité visuelle, fluidité, ergonomie, stabilité, maintenabilité, évolutivité.

## Effets absents des essais locaux
La dissolution (`viewer.lively`) est coupée sans carte graphique : les essais ne la voient que forcée. Avant une livraison, lancer aussi `DISSOUT=1 npm run test:e2e`, et attendre l'essai du simulateur d'iPhone (`Applications mobiles`), seul à dessiner sur une vraie carte.
