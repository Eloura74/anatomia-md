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
| Fiches d'anatomie (content/lexique/anatomie_fr.txt) | non | non |
| Repères mesurés : dimensions, niveau vertébral, structures voisines | non (calcul sur le maillage) | non |
| Physiologie animée et ses textes (content/lexique/physiologie_fr.txt) | non | non |
| Cas cliniques (dix : textes, signes, prise en charge, limites, questions), voyages, déglutition, vaisseaux par organe, textes de la comparaison homme / femme | non | non |
| Côtés gauche et droit des 1 073 paires de pièces | contrôle par le calcul du 26/12/2026 (position), pas une validation médicale | non |
| Animations « Voyage dans le corps », pouls, cerveau, trajet de l'ovocyte et leurs textes ; éclat du rendu « Lumière » (sans valeur de mesure) | non | non |
| Organes de l'anatomie féminine (HRA) et leurs noms et fiches | non | non |
| Corps féminin (HRA) : classement par système, noms français, côtés corrigés | non | non |
| Corps féminin : pièces reconstruites du scanner (crâne, côtes, membres, estomac, vaisseaux…) | non | non |
| Corps féminin : muscles des jambes, leur placement ; bras, mains et pieds articulés par calcul ; enveloppe dessinée (MakeHuman), étrangère au sujet anatomique | non | non |
| Questions posées en classe en direct | à la charge du professeur | non |
| Examens : énoncés, réponses attendues et propositions tirées des noms non relus | à la charge du professeur | non |

## Fiches de muscles : à vérifier en priorité
- Elles ont été **relevées automatiquement** (un petit modèle d'extraction a lu les pages) puis **traduites**, sans
  relecture ligne à ligne. Des erreurs d'extraction ou de traduction sont possibles.
- La source est un ouvrage de 1918 : terminologie et connaissances anciennes.
- Les pages lues (theodora.com) ne mentionnent pas toutes l'auteur ni l'édition sur la page elle-même : comparer à
  une édition imprimée ou numérisée de *Gray's Anatomy* (1918) lors de la relecture.

## Pré-contrôle par IA du 25/12/2026 (ce n'est pas une validation)
Déclenché par des critiques successives du contenu (rédigées par un autre assistant), dont les points ont été vérifiés
avant d'agir. La dernière portait sur le long du cou, les scalènes antérieur et postérieur et le plantaire.

- **Muscles** : les 206 fiches ont été comparées à des sources modernes (tables de Texas Tech, atlas musculaire de
  l'Université de Washington, Radiopaedia, StatPearls, Elsevier, Kenhub, deux articles), lues sous forme de résumés ou
  d'extraits par un outil. Une grande partie a été corrigée ou complétée ; les autres sont inchangées. Chacune cite ses
  sources (lignes `+` dans `muscles_fr.txt`, liste dans `scripts/lib/content.mjs`). « Comparée » ne veut pas dire que
  chaque propriété a été confirmée : plusieurs sources ne donnent que le muscle d'ensemble (colonnes des érecteurs du
  rachis, transversaires épineux).
- **Désaccords entre sources** écrits sur la fiche plutôt que tranchés : innervation des intertransversaires lombaires
  médiaux (postérieurs ou antérieurs), niveaux du splénius, de l'iliaque et du piriforme.
- **Niveaux radiculaires** : toutes les fiches qui en affichent citent désormais une source moderne. Les auteurs ne
  s'accordent pas toujours ; les divergences notables sont écrites sur la fiche (long de la tête, droits antérieur et
  latéral, grand psoas, coccygien, subscapulaire, grand rond, tibial postérieur, long fléchisseurs des orteils).
  D'autres sources donnent des intervalles différents de ceux retenus ailleurs.
- **Erreurs de fond trouvées** : éversion absente du court fibulaire, extension de hanche absente des ischio-jambiers,
  niveaux C6-C7 au lieu de C8-T1 pour les muscles de la main innervés par le médian, rond pronateur et fléchisseur
  radial du carpe en C6 seul, rotation du tronc absente des obliques, partie inspiratrice des intercostaux internes,
  chef profond du court fléchisseur du pouce, élévateurs des côtes, plusieurs champs vides.
- **Sources mal ciblées, remplacées** : court abducteur du pouce, opposant du pouce et lombricaux citaient une page sur
  le court fléchisseur du pouce.
- **Textes** : déglutition, côlon sigmoïde, vitamines produites par les bactéries, soutiens de l'utérus, conduits
  lactifères, placenta, rapports du pancréas avec le péritoine.
- **Seconde passe sur les muscles (25/12)** : origine et terminaison du ventre frontal inversées par rapport à l'usage
  actuel, niveaux du carré des lombes et du piriforme, étages du multifide, rameaux du nerf facial non précisés.
- **Non fait** : origines et terminaisons comparées seulement dans les grandes lignes, sauf les champs corrigés ;
  relations, variations et correspondance avec la forme 3D non vérifiées ;
  fiches d'anatomie (664) et noms français non recontrôlés ; modèles 3D non contrôlés.

## Fiches d'anatomie
- Rédigées **par une IA** à partir des passages du manuel OpenStax et des définitions Uberon cités sur chaque fiche.
  Des erreurs de lecture, de résumé ou de traduction sont possibles ; certaines précisions (rattachement d'une petite
  branche vasculaire, d'un noyau du cerveau) sont générales et reprennent surtout le nom de la structure.
- Beaucoup de fiches sont courtes : la source n'en disait pas plus. Rien n'a été ajouté de mémoire à dessein.
- Les noms français eux-mêmes ne sont pas relus.

## Repères mesurés
Calculés sur les maillages : encombrement, vertèbres à la même hauteur (cou et tronc seulement), pièces dont la surface
passe à quelques millimètres. La segmentation, la simplification et, pour le corps féminin, l'assemblage de trois
sources rendent ces mesures **approximatives** : deux structures peuvent être dites voisines à tort.

## Atlas de coupes et sonde de profondeur
- Les deux sont des **calculs géométriques sur les maillages** : ni scanner, ni IRM, ni données de patients.
- La tranche et le trajet ne montrent que ce que le modèle contient ; les surfaces ouvertes de la source peuvent
  donner un contour faux ou une épaisseur manquante. La peau de la source a des replis internes : la sonde ne garde
  que sa traversée d'entrée et de sortie.
- Un seul sujet, sans graisse ni fascias détaillés : **la sonde ne doit pas servir à préparer un geste**
  (ponction, injection). Le corps féminin, sans la plupart des muscles, donne des listes incomplètes.
- Aucun anatomiste n'a comparé ces tranches à des coupes de référence.

## Physiologie animée
Illustration pédagogique : mouvements, durées, couleurs et tracés sont choisis pour la lisibilité. Ce n'est ni une
simulation ni une mesure.

## Mouvements articulaires (non validés)
Épaule, coude, avant-bras, poignet, hanche, genou, cheville. L'axe est calculé sur le maillage (extrémité ou tête des
os, ligne des malléoles) ; à l'épaule, la scapula suit un rapport moyen de 1 pour 2 ; les muscles sont déformés par calcul. À faire vérifier par un anatomiste : position des axes,
trajet des muscles en fin de course, liste des muscles montrés comme agissant et opposés, texte de chaque phase.
Les textes reprennent les actions des fiches musculaires et le chapitre 11 d'OpenStax.

Doigts, cou, tronc et épaule sont des chaînes d'articulations (`rig.js`) dont la répartition des angles est simplifiée : cou,
moitié de la flexion au crâne et à l'atlas, moitié de la rotation entre atlas et axis (StatPearls NBK557516) ; tronc, angles
égaux sur les vertèbres lombaires et thorax rigide. Les particules suivent la ligne centrale des conduits du modèle : ni
vitesse, ni débit, ni taille à l'échelle ; en digestion, le sens dans le grêle est choisi d'après la position du cæcum.

## Relations et questions (non validées)
Les liens (attaches, nerfs) sont reconnus dans le texte des fiches musculaires par `scripts/lib/muscle-links.mjs`, puis
servent aux questions « Comprendre ». Une erreur de fiche devient donc une erreur de relation et de question.

## Organes, circulation, respiration : comparaison à StatPearls (25/12/2026, par une IA, extraits lus par recherche)
Corrigés : lobes du foie et volume de bile, dimensions du rein et nombre de néphrons, anneaux de la trachée, longueur de
l'intestin grêle, capacité de la vessie. Sans changement : cœur, aorte, thymus, vésicule, diaphragme, cycle cardiaque, circulation,
respiration, digestion, visites « aliments » et « air », encéphale, œsophage, langue, poumon, fémur, bassin. Nuancé : capacité de
l'estomac (2 à 3 litres ; OpenStax donne jusqu'à 4). Semi-épineux de la tête : les sources divergent sur le sens de la
rotation, la fiche le dit.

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

Un tableau de relecture classé par priorité (291 points, 25/12/2026) a été préparé à part pour l'auteur, avec une colonne
« Pré-contrôle IA » ; ses colonnes « Avis » sont vides : rien n'est relu tant qu'un professionnel ne l'a pas rempli et que les corrections ne sont pas reportées ici.

Dossier à remettre au relecteur : `node scripts/relecture/dossier.cjs sortie.docx [captures]` (demande le module docx). À son retour, reporter les
corrections dans `content/lexique/`, avec le nom du relecteur et la date, seulement s'il l'accepte.

Le mode relecture liste chaque étape des cas et des voyages. Les rubriques « Comprendre » et les questions sont dans le dossier Word.
Les fiches « Vaisseaux, nerfs, variations » (`vaisseaux_nerfs_fr.txt`) sont en annexe du dossier Word.

## Niveaux scolaires (4.5.0)
| Contenu | Relu | Validé |
|---|---|---|
| Explications, animations et questions du primaire (`content/niveaux/*primaire.txt`) | non | non |
| Explications, animations, cas et questions du collège (`content/niveaux/*college.txt`) | non | non |
| Jeux du primaire et enquêtes du collège (`jeux_primaire.txt`, `enquetes_college.txt`) | non | non |
| Rythmes du laboratoire de l'effort (`labo-rules.js`) | non | non |
| Angles et muscles actifs de la marche, de la course et du saut (`gait-rules.js`), textes associés | non | non |
| Laboratoires du lycée (`labos_lycee.txt`, `lycee-rules.js`) | non | non |

À relire par un enseignant du niveau (langue, programme) et par un professionnel de santé (exactitude des simplifications, conseils d'urgence des trois cas).

## Réponses aux questions (4.4.0)
Le moteur de questions n'écrit rien : il recopie une rubrique des fiches, ou une mesure du modèle. Relire les fiches, c'est donc relire les réponses. Reste à contrôler par un professionnel : le classement des muscles par mouvement (`musclesMoving`), déduit automatiquement du texte « Action ».
