# État réel (23/12/2026)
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

## Architecture
`AnatomyCore` (C++ pur) ← module de jeu Unreal (rendu, interaction, interface).
`Tools/` contrôle les ressources avant import. Les autres modules seront créés avec leur premier code.

## Tests
    g++ -std=c++17 -Wall -Wextra -ISource/AnatomyCore/Public Tests/atlas_test.cpp -o atlas_test && ./atlas_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/bodyparts_test.cpp -o bodyparts_test && ./bodyparts_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/session_test.cpp -o session_test && ./session_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/explode_test.cpp -o explode_test && ./explode_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/french_test.cpp -o french_test && ./french_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/refine_test.cpp -o refine_test && ./refine_test
    python Tests/test_assets.py
    python Tools/check_printf.py
    python Tools/check_shadowing.py
