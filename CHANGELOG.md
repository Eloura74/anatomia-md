# Changelog

## 5.3.0 (30/12/2026, branche `v3`)
- **Corps masculin complété : 934 → 2 456 pièces.** Nerfs crâniens et des membres, artères et veines de la tête et des membres, ligaments, capsules, bourses et gaines, nœuds lymphatiques, langue, pharynx, larynx, thyroïde, glandes salivaires, muscles de l'œil. Source : Z-Anatomy (CC BY-SA 4.0), dessinée sur le même corps, recalée sur 72 os (écart médian 0,29 mm).
- **Deux systèmes et deux vues** : Articulations, Lymphatique. 117 ensembles nommés (plexus brachial, polygone de Willis, ligaments du genou…).
- **Sept régions en détail** : main, pied, épaule, hanche et bassin, bouche et gorge, vaisseaux et nerfs de la tête, colonne et nerfs spinaux.
- **Une fiche sourcée pour chaque pièce ajoutée** (OpenStax, Uberon), non relue.
- Animations : circulation et pouls jusqu'aux membres et au cerveau ; artères du cerveau dans l'AVC, veines des jambes dans l'embolie, racines nerveuses dans la hernie, langue et pharynx dans la déglutition. Textes et voix corrigés en conséquence.
- Pièces très fines : largeur minimale à l'écran vues de loin, taille réelle de près.
- Style « Gravure » : les traits s'effacent là où les pièces sont minuscules (mains et pieds devenaient noirs). Planches légendées : numéros de pièces exacts au-delà de 2 048.
- Atelier : la fiche des muscles (origine, terminaison, innervation, action) s'affiche aussi pour une pièce de région.
- Écartés : oreille interne et rein de Z-Anatomy (licences sans usage commercial), encéphale et substance blanche (origine sans licence indiquée), grands fascias (ils cacheraient les muscles).

## 5.2.0 (29/12/2026, branche `v3`)
- **Galerie des animations** : toutes les animations en images, rangées par genre, avec recherche (Voir en mouvement, bouton Physiologie ou Ctrl + K).
- **Film de présentation dans l'application** : depuis la galerie ou Ctrl + K, et au choix au lancement (Apparence → Au lancement : ouverture courte, film complet, rien).
- **Frise d'activité** : pendant la marche, la course, le saut, l'escalier, l'accroupi et le tir, quels muscles travaillent et quand, avec un curseur à l'instant montré.
- Mouvements du corps entier : la préparation se fait pendant les temps morts, le premier départ n'attend plus.
- Cœur rapide : l'éclat des battements baisse avec le rythme, pour éviter un clignotement fort. Ouverture moins éblouissante.

## 5.1.0 (29/12/2026, branche `v3`)
**Animations**
- Trois mouvements de plus : monter un escalier, s'accroupir et se relever, tirer dans un ballon. Les pieds restent posés là où ils doivent être.
- Les muscles gonflent quand ils se contractent, dans tous les mouvements du corps entier.
- Rubans de lumière qui suivent la cheville et le poignet ; caméra qui tourne et se rapproche de ce que l'étape décrit.

**Ouverture et film**
- Ouverture animée au lancement : le cœur bat, les vaisseaux, le squelette et le corps apparaissent, puis le titre. Un clic la passe ; réglage dans Apparence. À revoir par Ctrl + K.
- Film de présentation de 57 secondes, tiré de l'application, avec voix de synthèse et musique originale ; intégré à la page de présentation.
- Vitrine : un plan de plus.

## 5.0.0 (29/12/2026, branche `v3`)
**Le corps entier bouge**
- Marche, course et saut : squelette et muscles ensemble, sol qui défile, muscles qui s'allument à leur moment du cycle, curseur pour s'arrêter sur un instant. Pour tous les niveaux.
- Primaire : le corps salue à l'arrivée, les organes s'assemblent en entrant dans un monde, confettis et mascotte qui saute quand un jeu est réussi.

**Lycée : son propre niveau**
- Quatre laboratoires : réflexe rotulien (marteau, message nerveux au ralenti, délai à mesurer, nerf coupé), glycémie (repas, effort, trois personnes), du muscle au sarcomère, débit cardiaque à l'effort. Questions et points à retenir.
- Trois schémas à légender. Les fiches complètes restent disponibles.

**Montrer et proposer l'application**
- « Pour qui ? » à la première ouverture : quatre niveaux expliqués.
- Mode vitrine : l'application se présente seule, en boucle et en plein écran (Apparence, Ctrl + K, ou adresse terminée par `#vitrine`).
- Page de présentation (`presentation.html`), avec les limites annoncées. `docs/VENDRE.md` : ce qui reste à faire avant de vendre.

**Corrections**
- Le modèle se centre dans la place laissée par le cahier d'activité.
- Primaire : bouton « Rejouer » illisible après un jeu.
- Téléphone : l'image était étirée pendant les activités du collège (4.6.0).

## 4.6.0 (29/12/2026, branche `v3`)
**Un écran par âge** : le niveau ne change plus seulement les mots, il change l'application.
- **Primaire** : écran clair à lui, sept mondes à toucher (mes os, mon cœur, je respire…), une bulle qui parle, une police pensée pour les lecteurs débutants (Andika).
  - Quatre jeux avec étoiles : cherche et trouve (tu brûles, tu chauffes), range les organes en les faisant glisser, remets dans l'ordre, vrai ou faux.
  - Carnet d'explorateur : chaque partie touchée s'y ajoute, avec son image 3D.
  - Les panneaux, menus et outils des grands ont disparu ; « Adulte » ouvre le choix du niveau.
- **Collège** : cinq enquêtes (hypothèse, trois indices à observer sur le modèle, conclusion à compléter), un laboratoire de l'effort où le cœur et les poumons du modèle suivent le curseur, cinq schémas 3D à légender.
  - L'appareil génital n'est plus affiché à l'accueil ; il reste accessible par la recherche.
- **Lycée et université** : inchangé.
- Voix enregistrée pour les 84 textes nouveaux.

## 4.5.0 (28/12/2026, branche `v3`)
**Niveaux scolaires** (Apparence, ou accueil) : Primaire, Collège, Lycée et université. Même application, mêmes modèles, autres explications.
- Primaire : 47 explications très courtes, 20 animations racontées simplement, 6 missions, questions et séance du jour adaptées.
- Collège : plus de 80 explications tournées vers la fonction, 30 animations, 3 cas cliniques, 6 parcours ; « Voir la fiche complète » ouvre celle de l'université.
- Toucher un petit os ou un petit muscle choisit l'ensemble que le niveau explique.
- Primaire : la peau (modèle nu) et l'appareil génital ne sont pas chargés ; corps féminin, organes en détail, cas cliniques et outils savants sont retirés.
- Verrou de l'enseignant : un code de 4 à 8 chiffres pour changer de niveau.
- Voix enregistrée pour tous ces textes.

## 4.4.1 (28/12/2026, branche `v3`)
**Corrections**
- **Captures, planches et images d'organe pouvaient sortir vides** juste après un changement de vue, sur une vraie carte graphique : la dissolution de la 4.4.0 était prise en cours de route. Trouvé par l'essai dans le simulateur d'iPhone.
- Vue côte à côte : pas de dissolution, deux états y alternent à chaque image.
- Essais : la batterie peut tourner avec la dissolution active (`DISSOUT=1`), et trois essais nouveaux la forcent.

## 4.4.0 (28/12/2026, branche `v3`)
**Rendu**
- Coupes pleines : os, muscles, cœur et poumons montrent une section nette, sans lambeaux d'une pièce dans l'autre.
- Maillages allégés pendant le mouvement, complets à l'arrêt : huit fois moins de triangles sur le corps entier.
- Dissection et systèmes : les couches se dissolvent au lieu de disparaître d'un coup.

**Fonctions**
- Poser une question en français, depuis l'accueil, la recherche ou Ctrl + K : la réponse recopie les fiches et se montre sur le corps.
- Séance du jour : dix questions choisies d'après vos révisions et vos erreurs, et votre série de jours.
- Noms des structures en anglais, au choix.
- Mes données : enregistrer sa progression et ses notes dans un fichier, les restaurer sur un autre appareil, revenir en arrière.
- Trois étapes de plus dans le tutoriel, avec leur voix.

## 4.3.0 (28/12/2026, branche `v3`)
**Mobile**
- Application Android (APK) et paquet iPhone (IPA, à signer), entièrement hors ligne : les deux corps, les quinze organes, les voix.
- Bouton retour d'Android, enregistrement dans Documents et partage du système, marges de l'encoche.

**Corrections**
- **Windows : douze organes sur quinze manquaient dans l'application installée**, et avec eux les cas cliniques qui s'en servent. Tous y sont, et l'essai automatique les vérifie un par un.

## 4.2.0 (27/12/2026, branche `v3`)
**Rendu**
- « Gravure » : une planche anatomique gravée, traits le long des fibres et contours à l'encre, avec une interface claire assortie.
- Quatre éclairages : studio, rasante, contre-jour, douce.
- Flou d'arrière-plan sur l'image à l'arrêt, mise au point au centre de la vue.
- Surfaces de coupe dessinées : muscle, os et organes ne sont plus une teinte unie.

**Fonctions**
- Lentille : voir les os, les organes ou les vaisseaux sous la surface, en promenant la souris (touche L).
- Planche légendée : la vue devient une page A4 ou une diapo, en PDF ou en image, avec noms, numéros ou lignes à remplir et corrigé.
- Étiquettes : chaque nom vise un point visible de sa structure.

**Contenu**
- Vaisseaux et nerfs du foie, du pancréas, de l'œsophage, de l'intestin grêle, du côlon, de l'appendice et du rectum.
- Dossier de relecture : ces fiches sont en annexe.

## 4.1.0 (26/12/2026, branche `v3`)
**Rendu**
- Qualité « Ultra » : ombres et occlusion pendant le mouvement, relief fin des muscles et des os, tissus humides, lumière diffusée.
- Pièces translucides plus nettes : le bord porte la matière, le centre laisse voir. Les cas du genou y gagnent beaucoup.

**Animations**
- Onzième cas : fuite de la valve mitrale (valve qui s'ouvre et se ferme, cordages, sang qui reflue, dilatation, réparation).
- « Côte à côte » : état sain et état malade ensemble, avec une seule caméra.
- « Vidéo » : l'animation enregistrée en 1920 × 1080, avec étiquettes, voix, source et mention « non relue ».

**Contenu**
- Vaisseaux, nerfs et variations pour 72 noms de structures, avec la page consultée.
- Dossier de relecture médicale au format Word, généré depuis les textes de l'application.

## 4.0.0 (26/12/2026, branche `v3`) : édition immersive
**Physiopathologie**
- Quatre nouveaux cas : phlébite et embolie pulmonaire, hernie discale, rupture du ligament croisé antérieur, arthrose du genou.
- Chaque cas a trois onglets : animation, « Comprendre » (signes, prise en charge, à retenir, limites) et questions. Une réponse
  montre l'instant de l'animation qui l'explique.
- Étiquettes reliées aux structures, qui suivent le mouvement.

**Voyages**
- Six trajets suivis dans les structures réelles : sang, aliments, urine, vision, ordre moteur, de la peau à la colonne.
- Mini-carte de face et de profil. Une structure cliquée ouvre sa fiche ; « Reprendre » revient au même instant.
- Les passages dont la structure manque dans le modèle sont en pointillé et nommés.

**Enseigner**
- Studio de cours : animation à un instant choisi, annotations sur les structures, question à la classe, plein écran, et questions
  reprises dans un examen noté.

**Apprendre**
- Révision par système, région et difficulté ; bilan par système tiré des réponses ; questionnaires des cas. Disponible aussi pour le corps féminin.
- Fiches reliées aux cas, aux trajets et aux coupes. « Focus » montre une structure et ses voisines immédiates.

**Rendu et réglages**
- Fondu entre les rendus. Caméra des cas sur ressort amorti, sans saut de vitesse.
- Test d'une minute : temps par image, appels de rendu, triangles, capacités de la carte.

**Corrections**
- Un cours affiché sans avoir été rechargé perdait l'isolement de la structure et le corps féminin.


## 3.9.0 (26/12/2026, branche `v3`)
**Cas cliniques**
- Mouvement continu, sans coupure entre les étapes : frise à faire glisser, « Voir sain », caméra qui accompagne l'action.
- Infarctus (cœur qui bat, plaque, caillot, ballonnet, stent), AVC (caillot, pénombre, bras qui retombe, retrait), fracture
  (choc, saignement, cal qui pousse depuis les bords), calcul rénal (contractions, à-coups, dilatation, laser).
- Deux nouveaux cas : pneumothorax et crise d'asthme.
- Vue en coupe pour l'infarctus, l'AVC, la fracture et le pneumothorax.
- Coronaires et lésion lisibles : l'éclat du muscle cardiaque est baissé.

**Finition**
- Accueil en quatre entrées : Explorer, Voir en mouvement, Cas cliniques, Apprendre.
- Comparaison : les noms ne recouvrent plus les têtes, et chaque sujet affiche sa propre source.
- Test de fluidité d'une minute, avec un résultat à copier.

**Corps féminin**
- Nouvelle silhouette (MakeHuman non gonflé), acceptée à l'écran par l'auteur le 26/12/2026 ; coiffure, sourcils et yeux dessinés.

## 3.8.0 (26/12/2026, branche `v3`)
**Ajouts**
- Comparer homme et femme : les deux corps côte à côte, à la même échelle, avec une seule caméra et sept sujets.
- Vaisseaux de chaque organe : neuf organes, aussi depuis leur fiche (« Voir ses vaisseaux »).
- La déglutition (corps masculin) : élévation de l'os hyoïde et du larynx, trajet du bol alimentaire.
- Cas cliniques animés : infarctus, AVC, fracture, calcul rénal. Du corps sain à la lésion, puis à la réparation.

**Contrôles et limites signalées**
- Gauche et droite vérifiées par le calcul dans tous les modèles (1 073 paires) ; essai automatique ajouté.
- Fiches du corps féminin : côtes gauches 6 à 11 incomplètes, avant-bras droit épaissi, sixième vertèbre lombaire réelle.

## 3.7.0 (26/12/2026, branche `v3`)
**Corrections**
- Animations : la vue ne tremble plus. Le travelling se faisait après la visée, qui avait donc une image de retard.
- Corps féminin : nouvelle enveloppe, dessinée (MakeHuman, CC0) et ajustée autour du squelette et des organes, qui ne sont
  ni coupés ni déformés pour y entrer. L'application la présente comme une représentation pédagogique.
- Corps féminin : épaules et coudes replacés ; les os de l'avant-bras ne percent plus la peau.

**Contrôles**
- `scripts/data/audit_female.mjs` : contrôle chiffré du corps féminin. Essais image par image de la caméra et de l'enveloppe.

## 3.6.0 (25/12/2026, branche `v3`)
**Ajouts**
- Rendu « Lumière » : enveloppe de verre bleu, cœur incandescent, vaisseaux et organes lumineux. Automatique pendant les
  animations du corps entier (bouton « Lumière » pour le couper), et au choix dans Apparence.
- « Voyage dans le corps » : un film en sept plans, de la peau au cerveau.
- Le pouls (onde partie du cœur), le cerveau en action (six fonctions), le trajet de l'ovocyte (corps féminin).
- Corps féminin : neuf animations au lieu de deux.

**Corrections**
- Corps féminin : nouvelle enveloppe, modelée, avec visage, seins, mains et pieds reconnaissables. Bras, mains et pieds
  articulés pour la suivre ; seins non aplatis.
- Qualité économique : le corps restait invisible en hologramme et rayons X.

## 3.5.0 (25/12/2026, branche `v3`)
**Ajouts**
- Tutoriel interactif au premier démarrage : 9 chapitres, 31 étapes faites dans la vraie application, avec « Montrez-moi »
  et la voix. Il se relance depuis l'accueil, l'aide ou Ctrl + K, chapitre par chapitre.
- Mouvements : doigts, cou (flexion, extension, rotation), tronc (flexion, extension, inclinaison).
- Physiologie : trajet de l'urine, de l'œil au cortex.
- Particules qui suivent la ligne centrale des vaisseaux, des bronches, du tube digestif, des uretères et des nerfs optiques.
- « Studio photo » : ombres douces et contours lissés dès que la vue s'arrête (Apparence, « Image à l'arrêt »).
- Travelling lent pendant les animations, jusqu'à ce que vous preniez la vue en main.

**Corrections**
- Épaule : la scapula et la clavicule bougent avec le bras.
- Les 29 derniers textes de physiologie, de visites et de fiches générales sont comparés à StatPearls ; capacité de l'estomac
  nuancée ; semi-épineux de la tête : divergence des sources signalée.

## 3.4.0 (25/12/2026, branche `v3`)
**Ajouts**
- Sept mouvements animés : épaule, coude, avant-bras, poignet, hanche, genou, cheville. Curseur de position, vitesse,
  réinitialisation, « Membre seul », un muscle à la fois.
- « Corps vivant » : cœur, respiration et circulation ensemble.
- Relations : os d'attache, nerf, muscles d'un même nerf, mouvements, depuis chaque fiche de muscle ou d'os.
- Apprendre : six parcours (découvrir, voir bouger, reconnaître, comprendre), progression et erreurs fréquentes.
- Voix française enregistrée, hors ligne : fiches, noms, visites, animations. Texte surligné, vitesse, pause.
- Dictionnaire de prononciation, et reprise des enregistrements : seul ce qui change est refait.

**Corrections**
- Fiches : long du cou, scalènes antérieur et postérieur, plantaire ; foie, rein, trachée, intestin grêle, vessie.
- Le panneau de droite ne passe plus sous la barre d'outils sur un écran moyen.

**Changements**
- Accueil réorganisé : Apprendre, Anatomie fonctionnelle, Physiologie, Visites, Coupes et sonde.
