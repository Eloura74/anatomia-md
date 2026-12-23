# État réel (23/12/2026)
| Fonction | État | Critère de validation |
|---|---|---|
| Version 4.1 (coupes remplies, outils, matériaux v2) | Essayée sous UE 5.9 (23/12/2026) | Retour : rotation souris inopérante, vue éclatée insuffisante |
| Souris et clavier (AnatomiaCanvas), vue éclatée, matériaux v3 | Codé, **jamais compilé ni essayé** | Essai sur la machine cible |
| Séparation des pièces, soudure des sommets | Testé hors Unreal | Tests/explode_test.cpp |
| Photoréalisme | **Non atteint** : maillages BodyParts3D réduits à 99 %, sans textures | Autres ressources sous licence vérifiée |
| Noms et fiches en français, animations, pathologies, DICOM, IA, installateur | À faire | À définir |

La vue éclatée est schématique : les positions et les rapports anatomiques n’y sont plus exacts.

## Architecture
`AnatomyCore` (C++ pur) ← module de jeu Unreal (rendu, interaction, interface).
`Tools/` contrôle les ressources avant import. Les autres modules seront créés avec leur premier code.

## Tests
    g++ -std=c++17 -Wall -Wextra -ISource/AnatomyCore/Public Tests/atlas_test.cpp -o atlas_test && ./atlas_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/bodyparts_test.cpp -o bodyparts_test && ./bodyparts_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/session_test.cpp -o session_test && ./session_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/explode_test.cpp -o explode_test && ./explode_test
    python Tests/test_assets.py
