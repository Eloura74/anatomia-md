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
| Fiches de muscles (content/lexique/muscles_fr.txt) | non | non |
| Physiologie animée et ses textes (content/lexique/physiologie_fr.txt) | non | non |
| Organes de l'anatomie féminine (HRA) et leurs noms et fiches | non | non |
| Corps féminin (HRA) : classement par système, noms français, côtés corrigés | non | non |
| Corps féminin : pièces reconstruites du scanner (peau, crâne, côtes, membres, estomac, vaisseaux…) | non | non |
| Corps féminin : muscles des jambes, leur placement ; seins aplatis, parties molles ramenées sous la peau | non | non |
| Questions posées en classe en direct | à la charge du professeur | non |

## Fiches de muscles : à vérifier en priorité
- Elles ont été **relevées automatiquement** (un petit modèle d'extraction a lu les pages) puis **traduites**, sans
  relecture ligne à ligne. Des erreurs d'extraction ou de traduction sont possibles.
- La source est un ouvrage de 1918 : terminologie et connaissances anciennes.
- Les pages lues (theodora.com) ne mentionnent pas toutes l'auteur ni l'édition sur la page elle-même : comparer à
  une édition imprimée ou numérisée de *Gray's Anatomy* (1918) lors de la relecture.

## Physiologie animée
Illustration pédagogique : mouvements, durées, couleurs et tracés sont choisis pour la lisibilité. Ce n'est ni une
simulation ni une mesure.

## Mode relecture
Il permet à un anatomiste de noter « Exact », « À corriger » ou « Je doute » sur chaque nom et chaque texte et
d'exporter ses remarques. **Aucun avis donné dans l'application ne change le statut « non validé »** : les
corrections se font dans `content/lexique/`, et la validation reste un acte de la personne qualifiée.

## Erreurs trouvées dans les modèles sources (23/12/2026)
Contrôle automatique : pour chaque paire gauche/droite, comparaison de la position des deux pièces.
Contrôle visuel : position de chacune des 45 structures corticales, vue de profil. Ce contrôle par le développeur
**n'est pas une validation anatomique**.

| Constat | Traitement |
|---|---|
| Cerveau (HRA) : les 140 paires portaient le côté opposé | Côtés inversés à la construction |
| Artères rénales et conduits déférents (HRA) : côtés échangés | Idem |
| Bras des colliculus supérieurs (BodyParts3D) : côtés échangés | Idem |
| Corps féminin (HRA) : mêmes 140 paires de l'encéphale au côté opposé ; ligaments ronds de l'utérus échangés | Côtés inversés à la construction |
| Corps féminin (HRA) : six vertèbres lombaires numérotées | **Affiché tel quel** ; variation du sujet ou erreur de la source, à vérifier |
| « frontal pole », « frontomarginal gyrus », « perirhinal gyrus » mal placés | Affichés « aire corticale à vérifier A, B, C », exclus des exercices |

Détail et motifs : `content/lexique/corrections_source.json`. Ces erreurs montrent que les noms des sources ne sont
pas fiables sans relecture : d'autres peuvent subsister, en particulier parmi les structures profondes.
Avant tout usage d'enseignement officiel, faire relire `docs/relecture_noms.csv` par un anatomiste.
