# État réel (23/12/2026)
| Fonction | État | Critère de validation |
|---|---|---|
| Hiérarchie, recherche, isolation, annulation | Codé, testé hors Unreal | Tests/atlas_test.cpp |
| Contrôle licences et intégrité | Codé, testé | Tests/test_assets.py |
| Projet Unreal | Squelette **jamais compilé** | Compilation sous Windows |
| Import des maillages, scène 3D, sélection | À faire | Structure cliquée = bon identifiant |
| Interface, fiches, coupes | À faire | Essai sur la machine cible |
| Physiologie, pathologies, DICOM, IA, installateur | À faire (phases 4 à 7) | À définir |

Couverture anatomique : **0 structure importée**.

## Architecture
`AnatomyCore` (C++ pur) ← module de jeu Unreal (rendu, interaction, interface).
`Tools/` contrôle les ressources avant import. Les autres modules seront créés avec leur premier code.

## Tests
    g++ -std=c++17 -Wall -Wextra -ISource/AnatomyCore/Public Tests/atlas_test.cpp -o atlas_test && ./atlas_test
    python Tests/test_assets.py
