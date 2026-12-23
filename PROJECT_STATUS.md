# État réel (23/12/2026)
| Fonction | État | Critère de validation |
|---|---|---|
| Atlas 3D (1258 maillages), sélection, recherche, isolation | Essayé par l’utilisateur sous UE 5.9 (23/12/2026) | Captures |
| Couches, translucidité, coupes, vue éclatée, caméra, capture PNG | Codé, **jamais compilé ni essayé** | Essai sur la machine cible |
| Matériaux (Content/Python/init_unreal.py) | Codé, **jamais exécuté** | Journal « materiau cree » |
| Classement par tissu, alias français, découpe du clic | Testé hors Unreal | Tests/bodyparts_test.cpp |
| Contrôle gauche/droite par le foie | Codé, résultat à lire à l’écran | « conforme » |
| Contrôle licences (Tools/validate_assets.py) | Testé, pas relié au téléchargement | Tests/test_assets.py |
| Coupes pleines, noms français, physiologie, pathologies, DICOM, IA, installateur, application empaquetée | À faire | À définir |

Couverture : jeu PART-OF de BodyParts3D. Atlas partiel, sans relecture anatomique.
Couleurs, grain des matériaux, classement par couche et vue éclatée : illustratifs.

## Architecture
`AnatomyCore` (C++ pur) ← module de jeu Unreal (rendu, interaction, interface).
`Tools/` contrôle les ressources avant import. Les autres modules seront créés avec leur premier code.

## Tests
    g++ -std=c++17 -Wall -Wextra -ISource/AnatomyCore/Public Tests/atlas_test.cpp -o atlas_test && ./atlas_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/bodyparts_test.cpp -o bodyparts_test && ./bodyparts_test
    python Tests/test_assets.py
