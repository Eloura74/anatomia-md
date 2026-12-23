# État réel (23/12/2026)

## Version web (23/12/2026)
| Fonction | État |
|---|---|
| Corps entier (934 pièces) : couches, recherche, fiches, visites, coupe, éclaté, mesure, étiquettes | Essayé dans Chromium sans carte graphique |
| Organes en détail : 11 ensembles, filtre, enveloppes, coupe, éclaté, étiquettes, présentation | Idem |
| Exercices (localiser, nommer) : séries de 10, bilan | Idem, ordinateur et écran de téléphone |
| Apparence : fenêtre sombre ou claire, 5 fonds de rendu, texte normal / grand / amphi, qualité auto | Idem |
| Partage de vue (lien et QR code), image, signalement d'erreur | Idem |
| Installation comme application et usage hors ligne (service worker) | Enregistrement vérifié ; usage hors ligne du site non essayé |
| Fichier autonome hors ligne | Essayé sans réseau dans Chromium |
| Comptes, abonnement, codes établissement | Codés, **désactivés**. Testés contre un simulateur, **jamais avec Supabase ni Stripe réels** |
| Mentions légales, confidentialité | Modèles avec champs « à compléter », **non relus par un juriste** |
| Déploiement Vercel | En ligne (branche `main`) |
| Installateur Windows (NSIS) | Compilé ; **jamais exécuté**. Non signé |
| Fluidité | **Non mesurée** sur carte graphique |

Limites : un seul sujet masculin ; les deux sources sont des personnes différentes et ne sont pas superposées ;
les ensembles « atrium », « ventricule » et « myocarde » du corps entier, incomplets dans la source, sont retirés.

## Version 2 (branche `holo`, à valider avant mise en ligne sur le site public)
| Fonction | État |
|---|---|
| Rendus hologramme et rayons X, projecteur, apparition par balayage | Essayé dans Chromium sans carte graphique, captures contrôlées |
| Repère d'orientation cliquable | Idem |
| Pyramide holographique (illusion de Pepper : **pas un véritable hologramme**) | Image contrôlée à l'écran, **jamais essayée avec une pyramide** |
| Relief rouge et cyan | Image contrôlée à l'écran, **jamais essayé avec des lunettes** |
| Palette de commandes, dissection, dessin et pointeur, notes, favoris, révision | Essais automatisés dans Chromium |
| Cours : composer, présenter, partager par lien, exporter, importer | Idem ; importation de fichier non essayée automatiquement |
| Prononciation (voix française installée sur l'appareil) | Codée, **jamais entendue** : l'environnement d'essai n'a pas de voix |
| Code découpé en modules, dépôt réorganisé, construction par Node chez Vercel | Construit et essayé ici |

La dissection retire des systèmes entiers dans un ordre choisi : ce n'est pas un protocole de dissection.
Notes, cours et révision restent dans le navigateur : ils ne suivent pas l'utilisateur d'un appareil à l'autre.

## Application Unreal (dossier unreal/)
Déplacée dans `unreal/` lors de la réorganisation : **non reconstruite depuis** (ses essais C++ hors moteur passent).

| Fonction | État | Critère de validation |
|---|---|---|
| Version 5.1 (souris, vue éclatée, matériaux v3) | Compilée et essayée sur la machine cible | Retour utilisateur positif |
| Version 6 : interface, accès rapides, fiches, animations, capture | Livrée ; compilation non confirmée | Essai sur la machine cible |
| Version 7 : lissage d’affichage, 3 visites guidées, étiquettes | Codée, **jamais compilée ni essayée** ; calculs testés (Tests/refine_test.cpp) | Essai sur la machine cible |
| Version 8 : correctifs (liste, visites, mesure), 9 fiches de plus, raccourcis | Codée, **jamais compilée dans Unreal** ; code C++ contrôlé avec une imitation du moteur | Essai sur la machine cible |
| Table des noms français et recherche | Testée hors Unreal (Tests/french_test.cpp) ; 1005 intitulés PART-OF relevés tous traduits | Relecture par un professionnel |
| Application autonome (Empaqueter.bat) | Écrite, **jamais exécutée** | Exécutable lancé sur la machine cible |
| Fiches | 18 fiches courtes, sources citées, non relues | Relecture par un professionnel |
| Photoréalisme | **Non atteint** : maillages BodyParts3D réduits à 99 %, sans textures | Autres ressources sous licence vérifiée |
| Pathologies, DICOM, assistant IA, installateur, multi-échelle | À faire | À définir |

Le lissage d’affichage modifie la surface montrée entre les sommets d’origine, sans ajouter de détail anatomique ; clics et mesures utilisent la géométrie d’origine. Il est désactivable et limité à 300 pièces affichées. BodyParts3D ne propose que des maillages OBJ réduits à 99 % (page de téléchargement consultée le 23/12/2026).

Les animations (battement, respiration) sont **illustratives** : amplitudes et rythmes choisis, non physiologiques.
La vue éclatée est schématique : les positions et les rapports anatomiques n’y sont plus exacts.

### Organisation
`AnatomyCore` (C++ pur) ← module de jeu Unreal (rendu, interaction, interface).
`Tools/` contrôle les ressources avant import. Les autres modules seront créés avec leur premier code.

### Essais (depuis unreal/)
    g++ -std=c++17 -Wall -Wextra -ISource/AnatomyCore/Public Tests/atlas_test.cpp -o atlas_test && ./atlas_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/bodyparts_test.cpp -o bodyparts_test && ./bodyparts_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/session_test.cpp -o session_test && ./session_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/explode_test.cpp -o explode_test && ./explode_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/french_test.cpp -o french_test && ./french_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/refine_test.cpp -o refine_test && ./refine_test
    python Tests/test_assets.py
    python Tools/check_printf.py
    python Tools/check_shadowing.py

