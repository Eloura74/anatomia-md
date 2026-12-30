# État réel (28/12/2026)

## Version 3 (branche `v3`, à valider avant mise en ligne sur le site public)
| Fonction | État |
|---|---|
| Examen noté : composer (5 types de question, en 3D et sur les coupes), essayer, passer en classe, noter, corriger à la main, publier la correction, exporter en CSV | Essayé avec deux navigateurs sur le même ordinateur (professeur 1440 px, un élève 390 px). **Jamais essayé avec une classe, sur un vrai Wi-Fi ni au doigt** ; export jamais ouvert dans Excel |
| Physiologie animée : cœur, circulation, respiration, digestion, « corps vivant » (battement et souffle ensemble), urine, voie visuelle ; particules dans les conduits | Essayée dans Chromium sans carte graphique. **Illustrative** : ni mesures, ni proportions, ni rythmes réels, non relue |
| Dix mouvements : épaule, coude, avant-bras, poignet, doigts, cou, tronc, hanche, genou, cheville (côté droit pour les membres, corps masculin) : os qui pivotent, muscles qui se raccourcissent et gonflent, curseur de position, « Voir en mouvement » depuis une fiche de muscle | Essayés dans Chromium sans carte graphique (sens du mouvement, retour exact à la position de départ, captures). **Déformation calculée, pas une simulation** : axe fixe, pas de ligaments ni de glissement des surfaces, amplitudes choisies ; des muscles peuvent traverser un os ou un autre muscle. Scapula et clavicule : rapport moyen de 1 pour 2, sans glissement sur le thorax. Tronc : seule la région lombaire plie. **Non relue** |
| Tutoriel interactif : 9 chapitres, 43 étapes, proposé au premier démarrage, relançable (accueil, aide, Ctrl + K) | Un essai automatique réalise toutes les étapes ; captures ordinateur et 390 px. **Jamais essayé avec un nouvel utilisateur ni au doigt** |
| Comparaison homme / femme (`features/compare/`) | Essayée dans Chromium sur les deux corps. Charge un second corps : mémoire plus élevée, **non mesurée** sur petite machine. Deux sujets précis, pas des moyennes |
| Vaisseaux de chaque organe | Écrit sur l'atlas d'origine : les vaisseaux ajoutés en 5.3.0 (vertébrales, cérébrales, veine porte) existent dans le corps mais ne sont pas repris par cette animation |
| Déglutition | Homme seulement. Langue, palais mou, pharynx et épiglotte montrés **immobiles** (5.3.0) : trajet du bol dessiné, élévation du larynx choisie pour la lecture |
| Onze cas cliniques animés (fuite de la valve mitrale, infarctus, AVC, fracture, calcul rénal, pneumothorax, asthme, embolie pulmonaire, hernie discale, ligament croisé antérieur, arthrose du genou) : frise, « Voir sain », étiquettes, caméra qui suit, « Comprendre » (signes, prise en charge, à retenir, limites), trois questions chacun | Essayés dans Chromium sans carte graphique ; captures sur le corps masculin et l'atelier du genou ; sept cas contrôlés par le calcul sur les deux corps (hernie : homme seulement ; genou : modèle de l'atelier, masculin). **Simplifiés, non relus, ni diagnostic ni traitement.** Dessinés, donc absents du modèle : plaque, caillots, stent, calcul, cal, drain, mucus, noyau du disque, greffe, ostéophytes. **Figurés en pointillé** : artères du cerveau, racine du nerf. Veines de la jambe absentes : la phlébite est montrée dans le bassin. Amplitudes exagérées. **Fluidité non mesurée** sur carte graphique |
| Qualité « Ultra » : ombres et occlusion en mouvement, relief et reflets humides des tissus, résolution supérieure | Captures contrôlées en rendu logiciel. **Fluidité jamais mesurée** sur carte graphique ; « Régler la qualité » ne la garde que si elle tient 50 images par seconde. Effet visuel : le relief et l'humidité ne sont pas des données du modèle |
| « Côte à côte » : état sain et état malade dans la même vue | Essayé dans Chromium (images des deux moitiés comparées). Dessine la scène deux fois |
| Export vidéo d'une animation (1920 × 1080, voix comprise, source et mention « non relue » incrustées) | Fichier MP4 H.264 et Opus produit et relu ici. Enregistrement en temps réel : la fenêtre doit rester visible. **Jamais essayé dans l'application Windows** ni ouvert dans PowerPoint |
| Vaisseaux, nerfs et variations : 81 noms de structures (148 pièces du corps masculin) | Relevés par une IA dans des pages StatPearls et un manuel de l'université d'État de Washington, **non relus**. Reins et os : pages inaccessibles, rubriques vides. Rubrique vide quand la page ne dit rien |
| Dossier de relecture (`scripts/relecture/dossier.cjs`) | 24 pages Word, généré depuis les textes de l'application |
| Rendu « Gravure » : teinte à plat, traits le long des fibres, contours par pièce | Captures contrôlées (corps, cœur, coupe, mouvement du coude) en rendu logiciel. **Style de dessin** : les traits ne sont pas des fibres mesurées. Dessine la scène deux fois ; fluidité **non mesurée** sur carte graphique |
| Quatre éclairages ; flou d'arrière-plan sur l'image à l'arrêt | Essayés (images comparées). Le flou demande 96 passes : durée **non mesurée** sur carte graphique |
| Surface de coupe dessinée (fascicules, mailles de l'os, grain) | Aspect **calculé, pas une histologie**. Voir « Sections pleines » |
| Sections pleines (4.4.0), rendu classique | Contrôlées sur captures (cuisse, thorax, plans médian et frontal). Les 934 pièces masculines sont fermées. **Corps féminin : seules les pièces fermées** (556 sur 1 010) ; les autres, les organes de l'atelier et les autres rendus gardent l'ancienne section. Deux pièces qui se chevauchent : la plus dure est montrée, choix d'affichage et non mesure. Le beige entre les organes et dans les cavités du cœur est l'intérieur de la peau, là où le modèle ne contient rien |
| Maillages allégés pendant le mouvement (4.4.0) | 2,54 millions de triangles ramenés à 0,30 million sur le corps entier vu en pied, 2,9 % des pixels changés de plus de 24 niveaux sur 255 ; image complète à l'arrêt. **Gain de fluidité jamais mesuré** sur carte graphique ni téléphone |
| Dissection et systèmes qui se dissolvent (4.4.0) | Essayé en rendu logiciel, à la demande : coupé en qualité économe, sans carte graphique ou si l'appareil demande moins d'animations. **Jamais vu à vitesse réelle** |
| Poser une question (4.4.0) : nerf, muscles d'un nerf ou d'un os, origine, terminaison, rôle, mouvement, vaisseaux, situation, voisins | Règles écrites à la main, ni intelligence artificielle ni réseau : une tournure imprévue peut échouer. La réponse **recopie des fiches non relues** ; une liste de muscles ne contient que ceux dont la fiche cite le mouvement, elle peut être incomplète. Questions de santé : refus et renvoi vers un médecin. Jamais essayé avec des étudiants |
| Séance du jour (4.4.0) | Essayée dans Chromium. Dix questions « nommer », série de jours gardée sur l'appareil |
| Niveaux scolaires (4.5.0) : primaire, collège | Textes **écrits par une IA, relus ni par un enseignant ni par un professionnel de santé, jamais essayés avec des élèves**. Les thèmes suivent l'idée générale des cycles 3 et 4, **sans correspondance vérifiée** avec les programmes en vigueur. Lycée et université partagent les textes actuels. Une explication couvre souvent tout un groupe (« les os de la main »). Corps féminin : environ 40 pièces sans explication au collège. Interface surtout au vouvoiement |
| Écrans par âge (4.6.0) : mondes, jeux et carnet du primaire ; enquêtes, labo et schémas du collège | Essayés de bout en bout par des tests automatiques, vus sur ordinateur et en 390 px. **Jamais essayés avec des élèves** ; textes écrits par une IA, non relus. Le lycée n'a pas encore son écran : il partage celui de l'université |
| Laboratoire de l'effort (4.6.0) | **Simulation**, pas une mesure : valeurs arrondies entre repos et sprint (75 à 190 battements, 15 à 45 respirations par minute, 0,5 à 2 L par respiration), temps accéléré six fois. À valider par un professionnel |
| Marche, course, saut (5.0.0), corps masculin | Essayés en rendu logiciel : alternance des pieds, contact au sol, retour exact au repos. **Allure plausible, pas une capture de mouvement** : courbes d'angles choisies d'après des valeurs publiées, muscles qui suivent les os sans les tirer, omoplate fixe, un seul rythme. Aux grandes flexions de hanche, l'arrière et l'intérieur de la cuisse s'étirent trop. **Jamais vus à vitesse réelle sur une carte graphique**, préparation du premier lancement non mesurée (environ 8 s ici, sans carte graphique) |
| Escalier, accroupi, tir dans un ballon (5.1.0) | Mêmes limites que la marche. Élan du tireur sans course d'approche, ballon et marches dessinés, vitesse du ballon ralentie. Gonflement des muscles **illustratif** : il suit la fenêtre d'activité, pas une force |
| Ouverture animée (5.1.0) | Contrôlée image par image en rendu logiciel. **Jamais vue à vitesse réelle** ; absente en primaire, sans carte graphique ou si l'appareil demande moins d'animations |
| Complément du corps masculin (5.3.0) : 1 522 pièces de Z-Anatomy | Recalage mesuré sur 72 os : écart médian 0,29 mm, 9 points sur 10 sous 2,1 mm, jusqu'à 5 mm à la mandibule et à la fibula. **Forme dessinée à la main par la source, non relue.** Vaisseaux digestifs tracés autour d'un intestin différent : position approchée, signalé sur la fiche. Un côté inversé dans la source (ligament temporomandibulaire latéral) corrigé d'après la position. Noms français de la source revus par une IA, **non validés** |
| Toujours absents du corps masculin | Moelle épinière dans le corps entier (présente dans l'organe « Moelle et rachis »), oreille interne et moyenne détaillées, vaisseaux lymphatiques et conduit thoracique, nerf phrénique, péricarde, plèvre, grands fascias |
| Corps féminin | **Inchangé en 5.3.0** : muscles du haut du corps, nerfs et vaisseaux des membres manquent toujours. Aucune source féminine libre trouvée pour eux ; le corps masculin n'est pas transposé |
| Sept régions en détail (5.3.0) | Mêmes pièces que le corps entier, réunies ; ouvertes et regardées en rendu logiciel. Membres : côté droit seulement |
| Sections des pièces ajoutées | 781 sur 1 522 ont une surface ouverte dans la source : coupées, elles paraissent creuses |
| Coût du complément (5.3.0) | 2 453 appels de rendu au lieu de 931. **Fluidité non mesurée sur carte graphique ni sur téléphone.** Au doigt, articulations et lymphatique sont masquées à l'ouverture |
| Frise d'activité musculaire (5.2.0) | Fenêtres simplifiées, relevées dans des pages citées puis arrondies. **Pas un enregistrement électromyographique**, non relue |
| Essais 5.3.0 | 93 tests unitaires passent. Navigateur, batterie complète sur `6ec89c3` : 225 tests, 212 passent, 5 ignorés (casque VR), 8 échecs : nombre de systèmes attendu périmé dans un test, 11 ensembles sans fiche, muscles sans fiche dans l'atelier, gravure trop noire et ses suites. Tous corrigés dans `d911d69` ; les fichiers en échec et 9 fichiers voisins relancés passent. **La batterie complète n'a pas été relancée après ces corrections.** Android : essai dans l'émulateur sans échec |
| Essais 5.2.0 | 92 tests unitaires passent. Navigateur : 219 tests, 213 passent, 5 ignorés (casque VR), 1 échec dû au test de la loupe au doigt (mesure trop tôt), corrigé puis fichier relancé trois fois sans échec |
| Clignotements (5.2.0) | L'éclat du cœur est réduit quand le rythme monte. **Aucun contrôle de photosensibilité n'a été fait** avec un outil dédié |
| Film de présentation | Images de l'application, sous CC BY-SA 2.1 Japon comme les modèles : un tiers peut le réutiliser en citant la source. Voix de synthèse, musique calculée pour ce film |
| Lycée (5.0.0) : quatre laboratoires, trois schémas | Essayés de bout en bout automatiquement. Thèmes repris du programme de spécialité de terminale (2019), **détail non vérifié point par point**. Textes écrits par une IA, non relus. Glycémie et débit cardiaque : simulations simplifiées. Nerf, moelle, marteau et sarcomère **dessinés**, absents du modèle |
| Mode vitrine, page de présentation (5.0.0) | Essayés automatiquement. Contact et mentions légales **à compléter** |
| Verrou de l'enseignant (4.5.0) | Empêche un changement par curiosité, **pas une protection** : effacer les données de l'application le retire |
| Noms anglais (4.4.0) | Noms du jeu de données d'origine, tels quels : ni Terminologia Anatomica, ni relus. Fiches et voix restent en français |
| Sauvegarde et restauration (4.4.0) | Aller et retour essayés dans Chromium. **Jamais passée d'un vrai PC à un vrai téléphone.** Fichier non chiffré : il contient vos notes |
| Lentille : os, organes, vaisseaux, nerfs ou muscles sous la surface | Essayée à la souris et au doigt (gestes simulés) dans Chromium |
| Planche légendée (noms, numéros, muette avec corrigé ; A4 ou diapo ; PDF ou PNG) | Essayée sur le corps et le cœur ; PDF relu ici. **Jamais imprimée**, ni ouverte dans l'application Windows. Noms non relus, modifiables avant export |
| Étiquettes à l'écran | Elles visent désormais un point visible de la pièce : contrôlé sur 25 noms |
| Application Android | Essayée dans un émulateur Android 15 : corps, quinze organes, voix, fichier écrit dans Documents, planche, animation. **Jamais essayée sur un vrai téléphone** ; fluidité non mesurée. Feuille de partage non essayée |
| Application iPhone | Essayée dans un simulateur d'iPhone : corps, quinze organes, voix, fichier, planche, animation. **Jamais installée sur un vrai iPhone** : le paquet n'est pas signé, il faut un identifiant Apple |
| Six voyages (sang, aliments, urine, vision, ordre moteur, de la peau à la colonne), mini-carte, « Explorer ici » puis reprise au même instant | Essayés sur les deux corps ; trajet contrôlé : la lueur reste à moins de 4 cm d'une structure montrée (1 à 2 cm hors estomac et rein), sauf passages annoncés comme absents. Capillaires, radiations optiques (homme), bras postérieur de la capsule interne, nerfs du bras : absents |
| Studio de cours : vues, animations à un instant choisi, annotations sur les structures, question, plein écran, reprise des questions dans un examen | Parcours complet essayé dans Chromium. **Jamais essayé par un enseignant.** Annotations sur le corps entier seulement |
| Révision ciblée (système, région, difficulté), bilan par système, questionnaires des cas | Essayés. Régions calculées par des repères simples sur le modèle : quelques structures de frontière peuvent être mal classées. Bilan tiré des seules réponses données sur l'appareil |
| Fiches : liens vers les cas, trajets et coupes ; « Focus » (structure et voisines) | Essayés. Liens écrits à la main, incomplets |
| Rendu « Lumière » (verre, organes et vaisseaux lumineux), automatique pendant les animations du corps entier, débrayable | Essayé dans Chromium **sans carte graphique**, ordinateur et 390 px, qualités haute et économique (sans halo). Fluidité **non mesurée** sur carte graphique. L'éclat est illustratif |
| Animations « Voyage dans le corps » (7 plans), pouls, aires du cerveau, trajet de l'ovocyte (corps féminin) | Essayées dans Chromium, **simplifiées**, textes écrits d'après OpenStax et StatPearls, **non relus**. Aires cérébrales montrées par gyrus entiers |
| « Studio photo » : ombres douces calculées quand la vue est immobile (40 passes, moins si l'appareil est lent) | Essayé en rendu logiciel seulement. **Temps de calcul non mesuré sur une carte graphique** ; se coupe dans Apparence |
| Relations d'une structure : os d'attache, nerf et muscles qu'il commande, mouvements ; choix d'un nerf | Essayées (unité et Chromium). **Extraites automatiquement du texte des fiches musculaires**, liste passée en revue par une IA : un lien absent n'est pas cité, il peut exister. Vaisseaux nourriciers : aucune donnée, non affichés. Les nerfs ne sont pas dessinés : le modèle ne les contient presque pas |
| Apprendre : 6 parcours (découvrir, voir bouger, reconnaître, comprendre), progression et erreurs fréquentes gardées sur l'appareil | Essayé dans Chromium, ordinateur et 390 px. Corps masculin seulement. Questions tirées des fiches, **non relues**. **Jamais essayé avec des étudiants** |
| Voix enregistrée (synthèse Kokoro, voix française) pour les fiches, noms, visites et animations ; texte surligné, vitesse réglable | Fichiers générés et lecture essayée dans Chromium. **Aucune écoute humaine complète** : des termes anatomiques peuvent être mal prononcés. Le site en ligne et l'installateur construit par GitHub n'ont que les textes guidés (visites, animations, organes) ; le jeu complet est dans l'installateur construit ici |
| Fiches de muscles (206 fiches, 416 des 439 pièces musculaires) | Relevées automatiquement d'un ouvrage de 1918 (domaine public) et traduites. Les 206 comparées à des sources modernes par une IA et corrigées au besoin (25/12), **aucune relue par un professionnel** |
| Fiches d'anatomie : chaque structure sélectionnable des deux corps (pièces **et ensembles**), chaque pièce et chaque atelier d'organe a un texte, vérifié par un essai qui les ouvre tous | **Rédigées par une IA** d'après OpenStax et Uberon, sources citées, **non relues**. Souvent brèves (une à quelques phrases). Essayées dans Chromium sans carte graphique |
| Repères sur le modèle (dimensions, niveau vertébral, voisins cliquables, « Montrer avec ses voisins ») | Calculés sur les maillages, essayés à l'écran ; **approximatifs** |
| Atlas de coupes (axiale, coronale, sagittale ; noms, loupe, exercice, coupe 3D liée) | Essayé dans Chromium, ordinateur et écran de 390 px ; **non comparé à des coupes de référence**. Molette et glisser au doigt : non essayés sur un appareil tactile |
| Sonde de profondeur (structures traversées, profondeur, épaisseur) | Essayée sur le thorax masculin ; géométrie d'un seul sujet, **ne sert pas à préparer un geste** |
| Recherche dans le texte des fiches | Essayée |
| Fiche imprimable / PDF | Mise en page contrôlée dans un PDF produit par Chromium ; boîte d'impression Windows **jamais essayée** |
| Voix de l'appareil, pour les textes non enregistrés (cours composés par le professeur) | Codée, **jamais entendue** : la machine d'essai n'a pas de voix |
| Anatomie féminine : utérus et ovaires, sein, placenta, bassin (organes détaillés) | Essayée dans Chromium |
| Corps féminin (bouton Homme / Femme, 1 007 pièces, trois sources) | Essayé dans Chromium sans carte graphique, ordinateur et écran de 390 px. **Composite et non vérifié** : organes de l'atlas HRA ; **enveloppe dessinée** (MakeHuman non gonflé, ajusté par sa morphologie et sa pose), étrangère au sujet, silhouette acceptée à l'écran par l'auteur le 26/12/2026 ; crâne, côtes, bras, pieds, estomac reconstruits automatiquement d'un scanner. Contrôle chiffré du 26/12 (`scripts/data/audit_female.mjs`) : périmètre des membres continu, peau symétrique ; peau pleine, l'intérieur n'est pas dessiné ; en transparence, 3,4 % des points des os dépassent (24 mm au plus, côtes droites), ainsi que des muscles des jambes et une partie du sein : rien n'est coupé ni déformé pour rentrer. Côtes, avant-bras et mains toujours issus du scanner d'origine (jeu de remplacement inaccessible). Jambes courtes et tronc long : c'est le sujet scanné. Muscles des jambes placés à quelques centimètres près. **Manquent** : muscles de la tête, du cou, du tronc (hors dos profond) et des bras, diaphragme, plancher pelvien, la plupart des nerfs. Avant-bras, mains et pieds en blocs, os non séparés. Six vertèbres lombaires dans la source. Pas de visites guidées ; digestion et cycle cardiaque animés, ni circulation ni respiration. Petits défauts visibles : fente de la peau aux cuisses, muscles qui se touchent aux mollets |
| Application Windows (dossier `desktop/`) | Construite, installée, ouverte (homme, femme, cœur, classe) puis désinstallée sur une machine Windows de GitHub, sans carte graphique (24/12/2026). **Non signée** (Windows affiche un avertissement). Sur le PC de l’auteur, il la dit fluide et fonctionnelle (24/12, retour non chiffré) ; classe en direct jamais essayée sur un vrai réseau |
| Mode relecture (avis sur les noms et les textes, export) | Essayé (ordinateur et écran de téléphone). Il **recueille** des avis : il ne valide rien |
| Test de fluidité d'une minute (cinq scènes, résultat à copier) | Essayé en rendu logiciel seulement |
| Test de fluidité avec réglage automatique | Essayé, mais **seulement sur des rendus logiciels** (dont le PC de l'auteur : 4 images par seconde). L'application avertit désormais quand la carte graphique n'est pas utilisée |
| Réalité virtuelle et augmentée (WebXR) | Essayée **sur un casque simulé** (IWER). **Jamais essayée sur un casque ni un téléphone réels** |
| Réalité augmentée : poser le modèle sur une surface détectée | Codée, **jamais essayée** (le simulateur ne détecte pas de surface) |
| Classe en direct (QR code, écran suivi, questions) | Essayée avec deux navigateurs sur le même ordinateur. **Jamais essayée sur un vrai réseau Wi-Fi ni avec une classe** |
| Lanceur Windows « Classe en direct.cmd » | Écrit, **jamais exécuté** |

Limites de la classe en direct : elle demande Node.js et ce dossier sur l'ordinateur du professeur, qui doit rester
allumé ; les élèves doivent être sur le même réseau (certains réseaux d'établissement isolent les appareils entre
eux) ; la liaison n'est pas chiffrée (HTTP local) ; dessins, pointeur et notes ne sont pas transmis. Le site en
ligne n'a pas de serveur de classe : la fonction n'y apparaît pas.

Limites de l'examen : il se passe **sous surveillance**. L'application masque les noms et signale qu'un élève a quitté la
page, mais ne verrouille pas l'appareil : un autre appareil, ou un élève qui sait lire les données de la page, peut
tricher. Un élève qui rejoint avec un autre navigateur crée une seconde copie (visible par son nom). La correction
des réponses écrites est automatique et imparfaite : le professeur peut changer chaque point. Les copies sont en
mémoire sur l'ordinateur du professeur ; la dernière liste de notes est gardée dans son navigateur jusqu'à « Effacer ».
Les noms des élèves sont des données personnelles : l'établissement reste responsable de leur usage.

iPhone et iPad : Safari n'offre pas la réalité augmentée du Web ; les boutons n'y apparaissent pas.

## Version web (23/12/2026)
| Fonction | État |
|---|---|
| Corps entier (934 pièces d'origine et 1 522 ajoutées) : couches, recherche, fiches, visites, coupe, éclaté, mesure, étiquettes | Essayé dans Chromium sans carte graphique |
| Organes en détail : 11 ensembles, filtre, enveloppes, coupe, éclaté, étiquettes, présentation | Idem |
| Exercices (localiser, nommer) : séries de 10, bilan | Idem, ordinateur et écran de téléphone |
| Apparence : fenêtre sombre ou claire, 5 fonds de rendu, texte normal / grand / amphi, qualité auto | Idem |
| Partage de vue (lien et QR code), image, signalement d'erreur | Idem |
| Installation comme application et usage hors ligne (service worker) | Enregistrement vérifié ; usage hors ligne du site non essayé |
| Fichier autonome hors ligne | Essayé sans réseau dans Chromium |
| Comptes, abonnement, codes établissement | Codés, **désactivés**. Testés contre un simulateur, **jamais avec Supabase ni Stripe réels** |
| Mentions légales, confidentialité | Modèles avec champs « à compléter », **non relus par un juriste** |
| Déploiement Vercel | En ligne (branche `main`) |
| Installateur Windows (NSIS) de la page autonome | Remplacé par l’application de `desktop/` (voir version 3) |
| Fluidité | **Non mesurée** sur carte graphique |

Limites : un seul sujet masculin ; les deux sources sont des personnes différentes et ne sont pas superposées ;
les ensembles « atrium », « ventricule » et « myocarde » du corps entier, incomplets dans la source, sont retirés.

## Version 2 (branche `holo`, à valider avant mise en ligne sur le site public)
| Fonction | État |
|---|---|
| Rendus hologramme et rayons X, projecteur, apparition par balayage | Essayé dans Chromium sans carte graphique, captures contrôlées |
| Repère d'orientation cliquable | Idem |
| Pyramide holographique (illusion de Pepper : **pas un véritable hologramme**) | Image contrôlée à l'écran, **jamais essayée avec une pyramide** |
| Relief rouge et cyan | Image contrôlée à l'écran, **jamais essayé avec des lunettes** |
| Palette de commandes, dessin et pointeur, notes, favoris, révision | Essais automatisés dans Chromium |
| Dissection : curseur, scalpel (retirer au clic), « couche visible », annuler | Essayée à la souris dans Chromium (le curseur refermait son propre panneau au premier toucher : corrigé). **Pas encore essayée au doigt sur un appareil tactile** |
| Cours : composer, présenter, partager par lien, exporter, importer | Idem ; importation de fichier non essayée automatiquement |
| Prononciation (voix française installée sur l'appareil) | Codée, **jamais entendue** : l'environnement d'essai n'a pas de voix |
| Code découpé en modules, dépôt réorganisé, construction par Node chez Vercel | Construit et essayé ici |

La dissection masque des structures (par système, au clic ou par ce qui se voit) : ce n'est pas un protocole de dissection.
Notes, cours et révision restent dans le navigateur : ils ne suivent pas l'utilisateur d'un appareil à l'autre.

## Application Unreal (dossier unreal/)
Déplacée dans `unreal/` lors de la réorganisation : **non reconstruite depuis** (ses essais C++ hors moteur passent).

| Fonction | État | Critère de validation |
|---|---|---|
| Version 5.1 (souris, vue éclatée, matériaux v3) | Compilée et essayée sur la machine cible | Retour utilisateur positif |
| Version 6 : interface, accès rapides, fiches, animations, capture | Livrée ; compilation non confirmée | Essai sur la machine cible |
| Version 7 : lissage d’affichage, 3 visites guidées, étiquettes | Codée, **jamais compilée ni essayée** ; calculs testés (Tests/refine_test.cpp) | Essai sur la machine cible |
| Version 8 : correctifs (liste, visites, mesure), 9 fiches de plus, raccourcis | Codée, **jamais compilée dans Unreal** ; code C++ contrôlé avec une imitation du moteur | Essai sur la machine cible |
| Table des noms français et recherche | Testée hors Unreal (Tests/french_test.cpp) ; 1005 intitulés PART-OF relevés tous traduits | Relecture par un professionnel |
| Application autonome (Empaqueter.bat) | Écrite, **jamais exécutée** | Exécutable lancé sur la machine cible |
| Fiches | 18 fiches courtes, sources citées, non relues | Relecture par un professionnel |
| Photoréalisme | **Non atteint** : maillages BodyParts3D réduits à 99 %, sans textures | Autres ressources sous licence vérifiée |
| Pathologies, DICOM, assistant IA, installateur, multi-échelle | À faire | À définir |

Le lissage d’affichage modifie la surface montrée entre les sommets d’origine, sans ajouter de détail anatomique ; clics et mesures utilisent la géométrie d’origine. Il est désactivable et limité à 300 pièces affichées. BodyParts3D ne propose que des maillages OBJ réduits à 99 % (page de téléchargement consultée le 23/12/2026).

Les animations (battement, respiration) sont **illustratives** : amplitudes et rythmes choisis, non physiologiques.
La vue éclatée est schématique : les positions et les rapports anatomiques n’y sont plus exacts.

### Organisation
`AnatomyCore` (C++ pur) ← module de jeu Unreal (rendu, interaction, interface).
`Tools/` contrôle les ressources avant import. Les autres modules seront créés avec leur premier code.

### Essais (depuis unreal/)
    g++ -std=c++17 -Wall -Wextra -ISource/AnatomyCore/Public Tests/atlas_test.cpp -o atlas_test && ./atlas_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/bodyparts_test.cpp -o bodyparts_test && ./bodyparts_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/session_test.cpp -o session_test && ./session_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/explode_test.cpp -o explode_test && ./explode_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/french_test.cpp -o french_test && ./french_test
    g++ -std=c++17 -ISource/AnatomyCore/Public Tests/refine_test.cpp -o refine_test && ./refine_test
    python Tests/test_assets.py
    python Tools/check_printf.py
    python Tools/check_shadowing.py

