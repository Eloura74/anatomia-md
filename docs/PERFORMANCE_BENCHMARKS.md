# Performances
Une seule mesure sur une carte graphique, faite par l'auteur dans l'application Windows (tableau plus bas).
L'environnement de développement rend la 3D par le processeur : ses durées ne sont pas publiées.

Tailles mesurées (avant compression réseau) au 23/12/2026 (version 3 au 24/12/2026 : site public 15,4 Mo, fichier hors ligne 30,6 Mo) :

| Élément | Taille |
|---|---|
| Données du corps entier (layer*.bin) | 9.9 Mo |
| Organes gratuits (cœur, cerveau, reins) | 4.0 Mo |
| Autres organes (chargés à la demande) | 4.8 Mo |
| Script (app.js) | 0.78 Mo |
| Feuille de style et polices des titres | 0.05 Mo |

À mesurer sur les machines des établissements visés (PC de salle sans carte dédiée, tablette, téléphone) :
temps jusqu'au premier affichage, fluidité en rotation, mémoire.

Rendu 2 (hologramme, rayons X) : plus coûteux que le classique (passes supplémentaires, animation à 30 images par
seconde au plus). La pyramide dessine la scène quatre fois, le relief deux fois. L'animation s'arrête en qualité
économique et quand l'appareil demande moins d'animations. **Le coût propre de chaque rendu n'est pas mesuré.**

## Mesurer sur vos machines (version 3)
Apparence → « Test de fluidité d'une minute » : corps entier, approche, coupe, corps vivant, infarctus (12 secondes chacun).
« Copier le résultat » donne le texte à coller ici. « Régler la qualité pour cet appareil » reste le test court de 4 secondes.

| Machine | Carte graphique | Écran | Images par seconde (haute / économe) | Date |
|---|---|---|---|---|
| PC Windows de l'auteur, navigateur **sans accélération** | aucune (Microsoft Basic Render Driver) | 1868 × 914 à 1×, 2,5 M de triangles | 4 / 4,5 (image nette au repos : 575 ms) | 24/12/2026 |
| PC Windows de l'auteur, **application Windows** | NVIDIA GeForce RTX 3060 (Direct3D 11) | 1920 × 983 à 1×, 2,5 M de triangles | 100 (les plus lentes : 99), qualité haute ; le test ne dépasse pas la fréquence de l'écran. Image nette au repos : 15 ms | 24/12/2026 |
| PC Windows de l'auteur, **application 4.0.0**, test d'une minute | NVIDIA GeForce RTX 3060 (Direct3D 11) | 1920 × 983 à 1×, 934 appels de rendu, 2,5 M de triangles (corps entier) | 100 dans les cinq scènes (5 % les plus lentes : 99 ; pire arrêt : 10 ms), qualité haute, plafonné par l'écran | 26/12/2026 |
| à remplir : **5.3.0**, corps complété (2 453 appels de rendu), à comparer à la ligne 4.0.0 | | | | |
| à remplir : **4.4.0**, maillages allégés et sections pleines, à comparer à la ligne 4.0.0 | | | | |
| à remplir : rendu **Gravure**, lentille et flou d'arrière-plan (4.2.0), jamais mesurés sur une carte graphique | | | | |
| à remplir : qualité **Ultra** (4.1.0), jamais mesurée sur une carte graphique | | | | |
| à remplir : PC sans carte dédiée, tablette, téléphone | | | | |
