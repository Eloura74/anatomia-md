# Architecture

Pas de cadriciel : modules JavaScript, three.js, esbuild. Le site est statique ; une seule fonction serveur.

## Flux

    content/lexique ─┐
    assets/anatomy ──┼─ scripts/build.mjs ─┬─ public/        site déployé (Vercel)
    web/src ─────────┘                     └─ dist/offline/  un fichier HTML autonome (installateur)

    navigateur ── /api/* ── api/index.mjs ── server/app.mjs ── server/lib/*

    classe en direct (ordinateur du professeur, sans Internet)
    navigateurs ── /classe/* ── scripts/classe-server.mjs ── server/classe.mjs

## web/src

| Dossier | Rôle | Dépend de |
|---|---|---|
| `core/` | état partagé, DOM, textes, stockage, messages | rien |
| `data/` | chargement (réseau ou données intégrées au fichier hors ligne) | core |
| `engine/` | 3D : vue, matériaux, caméra, étiquettes, boussole, projections | three |
| `engine/lumen.js` | rendu « Lumière » : verre additif, pièces incandescentes, onde de pouls, voile de profondeur de la peau | three, engine/effects |
| `engine/holo/` | rendus holographique et rayons X (shaders, projecteur) | three |
| `body/` | mode « corps entier » : visibilité, sélection, recherche, visites, exercices | core, engine |
| `organs/` | mode « organes en détail » | core, engine |
| `features/` | fonctions transversales, une par fichier | body, organs |
| `features/physiology/` | animations illustratives et leur lecteur ; `motion.js` (une articulation) et `rig.js` (chaînes) déforment les maillages | engine/effects, speech |
| `features/physiology/props.js` | bol alimentaire de la déglutition, et ligne centrale d'un conduit (`spine`) | three, engine/flow |
| `features/physiology/kit.js` | outils des scènes : repères dans le temps, zones peintes, déformations réversibles | three |
| `features/physiology/cases-more.js` | embolie, hernie, ligament, arthrose | kit |
| `features/physiology/journeys.js` | voyages : trajet calculé dans les conduits, pose de caméra `pose(T)` | kit, engine/flow |
| `core/native.js`, `core/save.js`, `features/native.js` | applications mobiles : pont, fichiers, bouton retour | Capacitor (posé par l'application) |
| `engine/tracer.js` | passe auxiliaire (pièce, normale, profondeur) : contours, recensement de ce qui se voit | viewer |
| `features/lens.js` | lentille : seconde vue de la scène dans un disque (`viewer.loupe`) | viewer, modes |
| `features/plate/` | planche légendée : prise de vue (`viewer.shoot`), mise en page, PDF | tracer, capture |
| `features/physiology/video.js` | export vidéo (MediaRecorder), image composée hors écran | speech, player |
| `features/physiology/guide.js` | étiquettes et mini-carte | three |
| `features/physiology/understand.js` | « Comprendre » et questionnaire d'un cas | learn/progress |
| `features/links.js` | passerelles des fiches (cas, trajets, coupe) et Focus | body, physiology, slices |
| `features/physiology/cases.js` | cas cliniques : chaque scène est une fonction du temps T (0 à nombre d'étapes) et de l'horloge ; accessoires, zones peintes, déformations, caméra, coupe | three, engine/flow, motion |
| `body/home.js` | accueil : quatre entrées, une seule ouverte | core |
| `features/performance/minute.js` | test de fluidité d'une minute, résultat à copier | body, physiology |
| `features/compare/` | second corps dans une seconde vue, caméras liées ; sujets dans `topics.js`, textes dans `comparaison_fr.txt` | engine, body |
| `features/relations.js` | relations d'une structure (`meta.links`, extrait des fiches par `scripts/lib/muscle-links.mjs`) | body, physiology |
| `features/tutorial/` | tutoriel interactif : `steps.js` (cible, geste attendu, démonstration), `player.js` (bulle) ; textes dans `content/lexique/tutoriel_fr.txt` | tout |
| `engine/flow.js`, `engine/still.js` | particules dans les conduits ; image affinée à l'arrêt (« Studio photo ») | three |
| `features/learn/` | parcours, questions de compréhension, progression | body, quiz, relations |
| `features/review/` | mode relecture | body, organs |
| `features/performance/` | test de fluidité | engine |
| `features/xr/` | réalité virtuelle et augmentée (WebXR) | engine |
| `features/classe/` | classe en direct, côté professeur et élève | view-link |
| `features/exam/` | examen : préparation, passage, notes | view-link, classe, slices, `shared/exam.mjs` |
| `partials/` | fragments HTML assemblés par `<!-- include: … -->` | |
| `styles/` | une feuille par zone ; `index.css` fixe l'ordre | |
| `pwa/` | installation et usage hors ligne | |

`main.js` est le seul endroit qui assemble le tout : charger les données, créer les vues, brancher les fonctions.

## Corps masculin, corps féminin

Deux jeux de données au même format : `data/atlas.json` + `layer*.bin` et `data/atlas_f.json` + `f_layer*.bin`.
`body/sex.js` choisit, mémorise et **recharge la page** au changement : rien n'est à remettre à zéro. Les liens de
vue portent `f=1`. Le corps féminin n'a pas de visites guidées. Ses animations sont celles que ses pièces permettent
(`FEMALE` et `ABSENT`, `features/physiology/player.js`) : pas de respiration ni de mouvements, digestion dès l'œsophage.

Il est assemblé par `scripts/data/build_female.mjs` (atlas HRA, raccords) et `female_extra.mjs` (pièces du scanner,
muscles des jambes). `female_pose.mjs` articule clavicules, scapulas, bras, mains et pieds du scanner pour suivre
la peau de l'atlas ; `female_envelope.mjs` ajuste l'enveloppe MakeHuman autour de l'ensemble ; `audit_female.mjs` contrôle le
résultat par le calcul. Chaque pièce venue d'ailleurs que l'atlas porte `src` (`ct`, `and`, `pos`, `mh`), affiché dans
sa fiche (`PART_SOURCES`, `body/sex.js`).

## Fiches et repères
- `content/lexique/anatomie_fr.txt` : une fiche par `@` (noms anglais exacts, sans côté) ou `@~` (expression
  régulière) ; lecture dans `scripts/lib/content.mjs` (`anatomy`). La construction **échoue** si un nom écrit ne
  correspond à aucune structure.
- `scripts/lib/relations.mjs` : à la construction, voisins de chaque pièce (grille de 2,5 mm) → `meta.near`.
- `web/src/body/fiche.js` : rendu de la fiche, dimensions, niveau vertébral, voisins. Sert au corps et aux organes.

## Atlas de coupes, sonde, impression
- `features/slices/section.js` : intersection d'un maillage avec un plan d'axe (contours), sans dépendance, testée
  hors navigateur. `panel.js` calcule la tranche à la volée sur les pièces chargées, la dessine sur un canevas 2D
  (côté droit du sujet à gauche de l'image), la nomme, la rend cliquable et cale la coupe 3D sur le même niveau.
- `features/probe/path.js` : des impacts d'un rayon aux intervalles traversés (faces d'entrée et de sortie).
  `panel.js` lance le rayon sur toutes les pièces non retirées à la main, visibles ou non.
- `features/print.js` : la fiche affichée et la vue du moment, mises en page pour l'impression ou le PDF.
- `body/search.js` cherche aussi dans le texte des fiches (index construit à la première recherche).

## Dissection

`features/dissection.js` : curseur par systèmes, scalpel (la structure cliquée est masquée) et « couche visible »
(une grille de rayons depuis la caméra ; le squelette est gardé). Chaque retrait s'annule.

## Application Windows

`desktop/main.js` (Electron) sert le site construit sur `localhost:47831` avec les scripts du dépôt, sans Internet.
Le port est fixe pour que les notes et cours restent à la même adresse. La classe en direct n'ouvre le port au réseau
que lorsqu'on la lance depuis le menu. `desktop/installer.nsi` fabrique l'installateur ;
`.github/workflows/windows.yml` le construit, l'installe et l'essaie sur une machine Windows.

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
| `anatomia.corps`, `anatomia.corps.vu` | corps affiché ; avertissement du corps féminin déjà lu |
| `anatomia.intro` | accueil déjà vu |
| `anatomia.session` | session de compte (si les comptes sont activés) |
| `anatomia.notes` | notes et favoris |
| `anatomia.revision` | structures à revoir |
| `anatomia.tutoriel` | tutoriel déjà proposé, chapitres faits |
| `anatomia.progression` | réponses par structure, étapes de parcours |
| `anatomia.lumiere` | rendu « Lumière » pendant les animations, activé ou non |
| `anatomia.voix` | vitesse de la voix, voix coupée ou non |
| `anatomia.lessons` | cours composés |
| `anatomia.review`, `anatomia.review.on` | avis de relecture et mode actif |
| `anatomia.classe.CODE` | identifiant tiré au hasard d'un élève : une seule réponse, et sa copie d'examen retrouvée |
| `anatomia.exams` | sujets d'examen du professeur, réponses comprises |
| `anatomia.exam.resultats` | dernière liste de notes reçue (noms d'élèves), jusqu'à « Effacer » |

Rien de tout cela n'est envoyé à un serveur. Un changement de navigateur ou d'appareil ne les emporte pas :
les cours s'exportent en fichier.

## Classe en direct
La séance vit en mémoire dans le serveur du professeur. Le professeur envoie un « écran » (le même format que les
liens de vue, plus les pièces masquées, le rendu, la phase de physiologie) ; chaque élève le reconstruit avec le code
des liens de vue. Les ordres du professeur ne sont acceptés que depuis l'ordinateur serveur, avec la clé affichée au
démarrage. Aucun nom, aucune trace.

## Examen

    shared/exam.mjs : forme du sujet, séance, correction, export CSV (aucune dépendance)
        ├── server/classe.mjs  : séance réelle ; POST /classe/prof (ordres), POST /classe/copie (élèves)
        └── features/exam/     : essai par le professeur, avec la même séance tenue dans le navigateur

- L'élève ne reçoit ni les bonnes réponses ni les pièces à localiser (`publicQuestion`) ; la correction se fait sur
  l'ordinateur du professeur. Les pièces « à nommer » sont transmises pour être montrées.
- Tant qu'un examen existe, l'écran du professeur n'est plus transmis ; il ne l'est pas non plus pendant la préparation.
- Une question garde la vue (couches, coupe, angle, ouverture de l'image) : un écran étroit recule la caméra.
- `features/exam/mode.js` : pendant l'examen, les clics 3D vont au sujet et aucun nom n'est affiché.

## Réalité virtuelle et augmentée
Le modèle n'est pas déplacé : c'est l'observateur (caméra et mains, dans un même groupe) qui est posé autour de lui
(`features/xr/placement.js`). La sélection, la coupe et les animations fonctionnent donc sans changement. Pendant la
session, `Viewer.tick()` est appelé par la boucle du casque.

## Ajouts de la 4.4.0
- `scripts/lib/lod.mjs` : au build, trois niveaux d'index allégés par pièce (`data/lod*.bin`), mêmes sommets ; marque aussi `mesh.closed` (surface fermée).
- `engine/lod.js` : `thin()` échange les géométries le temps d'un dessin non définitif. Partout ailleurs `item.mesh.geometry` est le maillage complet (clic, mesures, impression).
- `engine/caps.js` : sections pleines. Par pièce fermée coupée : deux passes de comptage dans le stencil, puis un rectangle dans le plan. Toutes les sections ont la même profondeur (`setDepth`) ; l'ordre de dessin (`RANK`, materials.js) décide. Tout tampon où l'on dessine la scène doit avoir `stencilBuffer: true`.
- `features/ask/` : `parse.js` (question vers rubrique et structure, sans navigateur), `answer.js` (lignes copiées des fiches), `panel.js`. Ne jamais y rédiger de contenu médical.
- `features/learn/seance-rules.js` (règles, testées) et `seance.js`.
- `core/backup.js` : format `anatomia-sauvegarde` version 1. Toute nouvelle clé `anatomia.*` est emportée d'office, sauf `PRIVATE`.
- `core/text.js` : `label()` suit la langue choisie, `french()` donne toujours le nom français.

## Corps entier en mouvement (5.0.0)
- `features/physiology/gait-rules.js` : angles et fenêtres d'activité (marche, course, saut), calcul pur. `walker.js` : 21 segments ; chaque sommet des os et des muscles reçoit jusqu'à quatre os (`skinIndex`, `skinWeight`), calculés une fois au premier usage. Le mouvement se fait sur la carte graphique : on pose `isSkinnedMesh` sur les maillages existants le temps de l'animation, `release()` rend tout. Les shaders maison incluent les morceaux `skinning` de three.js : tout nouveau shader de pièce doit le faire aussi.
- Deux familles : mouvements décrits par des angles (marche, course, saut) et mouvements à pieds placés (`placed` : escalier, accroupi, tir), où la hanche et le genou se déduisent de la place de la cheville (`reach`, `walker.js`). `stagecraft.js` : marches, ballon, rubans. `uFlex` et `uBelly` (`engine/effects.js`) épaississent le ventre d'un muscle dans le shader.
- **Complément du corps masculin** : `scripts/data/fbx_export.py` (FBX → maillages) puis `build_complement.mjs` (recalage, choix, noms) ajoutent des pièces marquées `x: 1` à la fin de `assets/anatomy/body`, sans toucher aux pièces d'origine. `content/lexique/complement_fr.tsv` fait foi : une pièce absente n'est pas intégrée ; `complement_groupes.tsv` décrit les ensembles. Relancer ensuite `build_regions.mjs` (ateliers « Régions ») et `thumbs.py`.
- Les animations, laboratoires et la comparaison lisent `original(meta.parts)` (`core/app.js`) : les pièces `x` y sont muettes, car leurs noms répondraient aux recherches. `extra: true` les réintègre, `more: { solid, ghost }` les montre sans effet. Primaire et collège ne les chargent pas (`core/level.js`).
- `uThin` (`engine/effects.js`) garde aux pièces très fines une largeur minimale à l'écran ; la mesure, les coupes et les clics utilisent la forme réelle.
- `features/galerie.js` : galerie et film. Aperçus dans `static/animations`, refaits par `scripts/galerie/apercus.mjs` ; une animation nouvelle doit avoir le sien (contrôlé par `galerie.test.mjs`). `frise.js` dessine les fenêtres de `gait-rules.js`.
- `features/ouverture.js` : `frame(t)` ne dépend que du temps ; `docs/film/` contient le script qui filme l'application image par image, avec une horloge virtuelle, et la musique calculée.
- La hauteur du corps vient du pied le plus bas ; `engine/track.js` fait défiler le sol d'autant que le pied d'appui recule.
- Les maillages allégés (`lod.js`) reçoivent les mêmes attributs au moment de l'échange.
- `features/ages/lycee.js` et `lycee-rules.js` : laboratoires ; contenu dans `content/niveaux/labos_lycee.txt`. `features/vitrine.js` : présentation automatique. `web/src/static/presentation.html` : page commerciale, statique.

## Écrans par âge (4.6.0)
- `web/src/features/ages/` : `enfant.js` (mondes, bulle, carnet de découvertes), `jeux.js` (quatre jeux ; `gamePick` détourne les clics sur le modèle), `carnet.js` (album, vignettes 3D), `college.js` (enquêtes, schémas, accueil), `labo.js` et `labo-rules.js` (effort ; règles pures, testées), `icons.js` (pictogrammes et mascotte dessinés pour l'application). Styles : `styles/ages.css`.
- Contenu : `content/niveaux/jeux_primaire.txt` et `enquetes_college.txt`, lus par `activities()` dans `scripts/lib/levels.mjs`, servis dans `meta.levels[niveau].play`. Un nom de structure ou d'animation inconnu fait échouer la construction.
- Le primaire impose ses réglages d'affichage (`prefs.js`, `FORCED`) et garde ceux de l'adulte, rendus au changement de niveau. Les panneaux des grands restent dans la page, masqués par `body.child` : leurs modules n'ont pas de cas particulier.
- Le labo pilote `vital` (`physiology/player.js`) : période du battement, de la respiration, amplitude. `calmDown()` les remet au repos.
- `discreet` (`core/level.js`) : pièces que le collège n'affiche que si on les cherche.

## Niveaux scolaires (4.5.0)
- Textes : `content/niveaux/` (fiches `D` quoi, `R` à quoi ça sert, `S` le sais-tu, `Q` question ; animations ; parcours). `scripts/lib/levels.mjs` les rattache aux structures et fait échouer la construction si un nom, une étape ou une question manque.
- `core/level.js` : lu au démarrage. `applyLevel(meta)` remplace animations et parcours avant tout le reste ; `markConcepts` pose `concept.card` et `concept.main` (la structure qui représente la fiche dans les listes et les exercices). Changer de niveau recharge la page.
- Primaire : `part.skip` empêche le chargement d'une pièce. Ne jamais remplacer cela par un simple masquage.
- Nouveau niveau : ajouter ses trois fichiers, son nom dans `LEVELS` des deux modules, et relire l'audit de `tests/unit/niveaux.test.mjs`.
