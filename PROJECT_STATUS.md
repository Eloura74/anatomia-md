# État réel (23/12/2026)
| Fonction | État | Critère de validation |
|---|---|---|
| Hiérarchie, masquage, annulation, lecture OBJ et noms | Codé, testé hors Unreal | Tests/*.cpp |
| Contrôle licences (Tools/validate_assets.py) | Codé, testé, **pas encore relié au téléchargement** | Tests/test_assets.py |
| Projet Unreal (socle) | Compilé sous Windows, UE 5.9 | Éditeur ouvert |
| Scène 3D, sélection, recherche, fiche minimale | Codé, **jamais compilé ni essayé** | Essai sur la machine cible |
| Orientation gauche/droite et couleurs | À vérifier | Foie du côté droit du sujet |
| Noms français, coupes, transparence | À faire | À définir |
| Physiologie, pathologies, DICOM, IA, installateur | À faire | À définir |

Couverture : jeu PART-OF de BodyParts3D, compté à l’écran après chargement. Atlas partiel.

## Architecture
`AnatomyCore` (C++ pur) ← module de jeu Unreal (rendu, interaction, interface).
`Tools/` contrôle les ressources avant import. Les autres modules seront créés avec leur premier code.

## Tests
    g++ -std=c++17 -Wall -Wextra -ISource/AnatomyCore/Public Tests/atlas_test.cpp -o atlas_test && ./atlas_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/bodyparts_test.cpp -o bodyparts_test && ./bodyparts_test
    python Tests/test_assets.py
