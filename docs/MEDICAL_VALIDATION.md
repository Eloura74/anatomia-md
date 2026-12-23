# Validation médicale
Aucune relecture anatomique ni validation spécialisée. Usage clinique exclu.

| Contenu | Relu | Validé |
|---|---|---|
| Géométrie BodyParts3D telle qu'affichée | non | non |
| Noms français (content/lexique/noms_fr.tsv) | non | non |
| 18 fiches (content/lexique/fiches_fr.txt) | non | non |
| Animations (illustratives) | non | non |
| 3 visites guidées (content/lexique/visites_fr.txt) | non | non |
| Surface lissée à l’affichage | non | non |

## Version web
| Contenu | Relu | Validé |
|---|---|---|
| Géométrie BodyParts3D 3.0 et groupements de la source | non | non |
| Géométrie Human Reference Atlas telle qu'affichée | non (la source a ses propres relectures, non vérifiées ici) | non |
| Classement par système, couleurs, régions cérébrales colorées | non | non |
| Noms français (organes_fr.tsv, ajouts à noms_fr.tsv) | non | non |
| Rendus hologramme et rayons X (effets visuels, sans valeur d'imagerie) | sans objet | sans objet |
| Ordre de la dissection (retrait par système, pas un protocole de dissection) | non | non |
| Cours composés par les utilisateurs | à la charge de leur auteur | non |

## Erreurs trouvées dans les modèles sources (23/12/2026)
Contrôle automatique : pour chaque paire gauche/droite, comparaison de la position des deux pièces.
Contrôle visuel : position de chacune des 45 structures corticales, vue de profil. Ce contrôle par le développeur
**n'est pas une validation anatomique**.

| Constat | Traitement |
|---|---|
| Cerveau (HRA) : les 140 paires portaient le côté opposé | Côtés inversés à la construction |
| Artères rénales et conduits déférents (HRA) : côtés échangés | Idem |
| Bras des colliculus supérieurs (BodyParts3D) : côtés échangés | Idem |
| « frontal pole », « frontomarginal gyrus », « perirhinal gyrus » mal placés | Affichés « aire corticale à vérifier A, B, C », exclus des exercices |

Détail et motifs : `content/lexique/corrections_source.json`. Ces erreurs montrent que les noms des sources ne sont
pas fiables sans relecture : d'autres peuvent subsister, en particulier parmi les structures profondes.
Avant tout usage d'enseignement officiel, faire relire `docs/relecture_noms.csv` par un anatomiste.
