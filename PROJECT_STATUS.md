# État réel (23/12/2026)
| Fonction | État | Critère de validation |
|---|---|---|
| Atlas 3D, recherche, couches, coupes, matériaux v1 | Essayé par l’utilisateur sous UE 5.9 (23/12/2026) | Captures |
| Matériaux v2, section remplie, fond, éclairages, profils graphiques | Codé, **jamais compilé ni essayé** | Essai sur la machine cible |
| Survol, multi-sélection, mesure, repères, vues, exercice, présentation | Codé, **jamais compilé ni essayé** | Essai sur la machine cible |
| Classement, format des repères et des vues, masquage | Testé hors Unreal | Tests/*.cpp |
| Noms et fiches en français, animations, pathologies, DICOM, IA, installateur | À faire | À définir |

La section « remplie » colore les faces internes d’un maillage fermé : ce n’est pas un tissu modélisé.
La mesure porte sur un modèle générique : aucun usage clinique.

## Architecture
`AnatomyCore` (C++ pur) ← module de jeu Unreal (rendu, interaction, interface).
`Tools/` contrôle les ressources avant import. Les autres modules seront créés avec leur premier code.

## Tests
    g++ -std=c++17 -Wall -Wextra -ISource/AnatomyCore/Public Tests/atlas_test.cpp -o atlas_test && ./atlas_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/bodyparts_test.cpp -o bodyparts_test && ./bodyparts_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/session_test.cpp -o session_test && ./session_test
    python Tests/test_assets.py
