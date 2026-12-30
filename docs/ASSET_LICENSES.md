# Licences
Aucune ressource redistribuée dans l’archive. `unreal/Tools/telecharger_donnees.bat` télécharge BodyParts3D 4.0 (PART-OF) sur le poste, sans vérification par empreinte de référence (empreintes notées dans provenance.txt).

- BodyParts3D : CC BY 4.0 selon https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html (page datée du 27/02/2025).
  Attribution : « BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International ».
  Vérifier aussi les mentions contenues dans les fichiers téléchargés.
- Terminologia Anatomica : non vérifiée. Z-Anatomy : voir la version web.
- content/lexique/noms_fr.tsv : traduction française des intitulés BodyParts3D, rédigée pour ce projet, non validée.
- content/lexique/fiches_fr.txt : textes rédigés pour ce projet à partir des faits des pages OpenStax et Oregon State
  citées dans chaque fiche (consultées le 23/12/2026). Aucun texte ni image de ces ouvrages n'est recopié.
  Les licences de ces ouvrages sont à vérifier avant toute reprise de leur contenu.
- unreal/Build/Windows/Application.ico : dessin original créé pour ce projet.
- content/lexique/visites_fr.txt : textes rédigés pour ce projet à partir des pages citées dans chaque visite.

## Version web et installateur (dossier web/)
Contrairement à l'application Unreal, la version web **redistribue** des modèles.

- Corps entier : BodyParts3D 3.0, © The Database Center for Life Science, CC BY-SA 2.1 Japon, copie
  https://github.com/Kevin-Mattheus-Moerman/BodyParts3D. Surfaces simplifiées ; les maillages dérivés restent sous
  la même licence (partage à l'identique : un tiers peut les réutiliser).
- Complément du corps masculin (1 522 pièces, couches 1 à 9, champ `x`) : **Z-Anatomy**, CC BY-SA 4.0, lu le 30/12/2026 dans
  https://github.com/LluisV/Z-Anatomy, commit `6c7f9016` (`LICENSE`, `Resources/Models/License.txt`, fichiers `Resources/Models/FBX`).
  Attributions demandées : « BodyParts3D - The Database Center for Life Science - CC-BY-SA 2.1 Japan » et « Z-Anatomy - The open
  source atlas of anatomy - CC-BY-SA 4.0 ». Nerfs crâniens : « Cranial Nerves and Foramina », University of Dundee, CAHID, CC BY 4.0.
  Modifications : recalage, simplification, quantification, noms français (`content/lexique/complement_fr.tsv`).
  **Non repris** : « Anatomy of the Inner Ear » (CC BY-NC-SA) et « Kidney » (CC BY-NC), interdits à la vente ; « Brainder » et « White
  matter » (Université de Washington), sans licence indiquée : ni encéphale, ni substance blanche, ni moelle.
  Le dépôt officiel https://github.com/Z-Anatomy renvoie, pour un usage commercial, à un document en ligne **que nous n'avons pas pu
  lire** : la CC BY-SA 4.0 permet la vente avec mention et partage à l'identique, mais il faut lire ce document et prévenir les auteurs avant de vendre.
- Organes en détail : Human Reference Atlas (HuBMAP, NIH), corps masculin v2.0, CC BY 4.0,
  https://github.com/hubmapconsortium/ccf-releases (v2.0/models/3d-vh-m-united.glb.zip). Visible Human (NLM) et atlas
  cérébral Allen. Modifications : quantification, retrait de triangles redondants, gros vaisseaux recoupés près du
  cœur, couleurs et grain illustratifs, noms français.
- Anatomie féminine : Human Reference Atlas, corps féminin v2.0 (`v2.0/models/3d-vh-f-united.glb.7z`, même dépôt).
  Licence CC BY 4.0 lue dans les fiches officielles `v2.0/markdown/ref-organs/3d-vh-f-*.md` (utérus, ovaires, sein,
  placenta, bassin) le 24/12/2026. Auteurs : Kristen Browne, Heidi Schlehlein. DOI : HBM228.JBNJ.299 (utérus),
  HBM378.VWZG.633 et HBM989.SNHP.535 (sein), HBM796.CQJZ.982 (placenta), HBM427.CCRP.887 (bassin).
- Corps féminin (`assets/anatomy/female/`) : **composite de trois sources**, 1 007 pièces.
  1. `3d-vh-f-united.glb` ci-dessus (CC BY 4.0), SHA-256 `472567a5…2b529c`. Placenta retiré. Sa peau n'est plus affichée : elle sert de repère de pose et autour des aréoles.
  2. *The Every Body Exhibit* v0.4, Solara Frequency Foundation, CC BY 4.0 (`LICENSE-MODEL.md` lu le 24/12/2026) :
     https://github.com/sistersodium/every-body-exhibit, commit `1c680d69`, `model/every_body_female_v0.4.glb`,
     SHA-256 `1aa62b85…808671`. Seules les pièces reconstruites du scanner sont prises (crâne, ceinture
     scapulaire, côtes, sternum, cartilages costaux, membres supérieurs, pieds, muscles profonds du dos, estomac,
     œsophage, thyroïde, surrénales, quelques vaisseaux). Segmentation par TotalSegmentator (Apache-2.0) ou seuil.
     **Non vérifiées par un anatomiste, ni par leur auteur ni par nous.** Mention demandée : « The Every Body Exhibit,
     Solara Frequency Foundation (CC BY 4.0). Reviewed organs: Human Reference Atlas 3D Reference Object Library
     v1.2, HuBMAP (CC BY 4.0). Derived from the Visible Human Project, courtesy of the U.S. National Library of
     Medicine. » La NLM ne cautionne pas ce produit.
  3. Andreassen T.E. et coll., *Scientific Data* 10, 34 (2023), https://doi.org/10.1038/s41597-022-01905-2 ; jeu de
     données https://digitalcommons.du.edu/visiblehuman/1/, licence CC BY 4.0 lue sur cette page le 24/12/2026.
     Maillages repris déjà convertis et placés depuis https://github.com/slorksmo/human-atlas, commit `5bb5713`
     (détail des transformations dans son `public/ATTRIBUTION.md`). Aucun de ses os empruntés au corps masculin.
  4. Enveloppe corporelle : maillage, cibles et squelette de MakeHuman, pris dans
     https://github.com/makehumancommunity/mpfb2, commit `30c159e4` (`src/mpfb/data`) ; ces données sont en **CC0 1.0**
     (`LICENSE.md` et `LICENSE.ASSETS.md` lus le 26/12/2026). Le code de MPFB (GPL) n'est ni utilisé ni distribué.
     Cils et yeux : ressources MakeHuman du même dépôt (CC0). Coiffure et sourcils : dessinés ici par le programme, sans ressource tierce.
     **Silhouette dessinée, étrangère au sujet anatomique** : ajustée par sa morphologie et sa pose, sans gonflement local.
  Modifications : recalage des repères, clavicules, scapulas, bras, mains et pieds du scanner articulés dans la pose de
  la peau de l'atlas (rotations ; doigts dépliés, avant-bras tordu), surfaces simplifiées
  (2,2 millions de triangles), couleurs illustratives, noms français, côtés de l'encéphale corrigés.
- Application Windows (`desktop/`) : Electron 45 (MIT) et Chromium (licences jointes à l'application :
  `LICENSE.electron.txt`, `LICENSES.chromium.html`) ; installateur NSIS (licence zlib).
- **Manuel OpenStax *Anatomy and Physiology 2e* : licence CC BY-NC-SA 4.0 (pas d'usage commercial)**, constatée le
  24/12/2026 dans son dépôt officiel. Les fiches n'en reprennent que des faits, reformulés en français et cités ;
  aucun texte, tableau ni image n'est copié. À faire confirmer par un juriste avant de proposer une offre payante.
- Fiches de muscles (`content/lexique/muscles_fr.txt`) : d'après H. Gray, *Anatomy of the Human Body*, 1918, domaine
  public, lu sur les pages theodora.com citées dans chaque fiche (consultées le 24/12/2026). Traduction rédigée pour
  ce projet. La mise en page et les ajouts du site lu ne sont pas repris.
- Textes de physiologie : faits de l'ouvrage OpenStax (ci-dessus), reformulés et cités.
- Fiches d'anatomie (`content/lexique/anatomie_fr.txt`) : rédigées en français par une IA le 24/12/2026 à partir :
  - de faits du manuel OpenStax ci-dessus, lu dans https://github.com/openstax/osbooks-anatomy-physiology
    (numéro de section cité sur chaque fiche ; table des sections dans `sources_anatomie.json`) ;
  - de définitions de l'ontologie **Uberon**, licence CC BY 3.0, https://github.com/obophenotype/uberon
    (`src/ontology/uberon-edit.obo`), reformulées en français, identifiant cité sur chaque fiche.
  **Le manuel OpenStax interdit l'usage commercial** : des faits reformulés ne sont en principe pas protégés, mais
  c'est à faire confirmer par un juriste avant toute offre payante. Aucun texte, tableau ni image n'est copié.
- Essais de réalité virtuelle : IWER (Meta, licence MIT), installé à part pour les essais, non redistribué.
- Bibliothèques : three.js 0.170.0, three-mesh-bvh 0.8.3, meshoptimizer 1.3.0, qrcode-generator 2.0.4 (MIT).
- Police du primaire : Andika (SIL International), SIL Open Font License 1.1 (paquet @fontsource/andika 6.0.1).
- Police des titres : Chakra Petch, SIL Open Font License 1.1 (paquet @fontsource/chakra-petch 5.3.1), servie par le
  site ; son texte de licence est joint à `licences.txt`.
- Rendus holographiques, projecteur au sol et repère d'orientation : code écrit pour ce projet, sans image ni modèle
  ajouté.
- content/lexique/organes_fr.tsv : traductions rédigées pour ce projet, non validées.
- web/installer/anatomia.ico : dessin original.
- Modification signalée : des noms erronés des deux sources sont corrigés (`content/lexique/corrections_source.json`).
- Icônes de l'application et de l'interface (web/src/static, web/src/partials) : dessins originaux.

Conséquence commerciale : les modèles sont sous licences libres. BodyParts3D impose le partage à l'identique.
L'offre payante ne peut pas revendiquer d'exclusivité sur les modèles ; elle vend le service (logiciel, exercices,
accompagnement). À faire confirmer par un juriste.

## Voix enregistrées (`assets/voice/`, `dist/voice/`)
| Élément | Provenance | Licence |
|---|---|---|
| Modèle de synthèse Kokoro-82M (ONNX, `kokoro-v1.0.onnx`, SHA-256 `7d5df8ec…`) | https://huggingface.co/hexgrad/Kokoro-82M, fichiers pris sur github.com/thewh1teagle/kokoro-onnx (version `model-files-v1.0`) | Apache 2.0 |
| Voix `ff_siwis` | entraînée sur la base SIWIS (Université d'Édimbourg), https://datashare.is.ed.ac.uk/handle/10283/2353 | CC BY 4.0 |

Seuls les fichiers son sont distribués. Le modèle et espeak-ng (GPL, pour la phonétisation) ne servent qu'à
l'enregistrement et ne sont pas dans l'application. Voix écartées : `tom` de Piper (données AGPL), et les autres voix
françaises de Piper (affinées à partir d'une voix anglaise dont les données sont réservées à la recherche, à vérifier).

## Avant de vendre : points de licence à faire trancher par un juriste
| Élément | Contrainte | Effet |
|---|---|---|
| BodyParts3D (corps masculin) | CC BY-SA 2.1 Japon : partage à l'identique | Vente permise avec mention, mais les modèles dérivés restent sous cette licence : un client peut les redistribuer |
| Z-Anatomy (complément du corps masculin) | CC BY-SA 4.0 ; document sur l'usage commercial non lu | Vente permise par la licence avec mention et partage à l'identique ; à confirmer auprès des auteurs |
| OpenStax, Anatomy and Physiology 2e | Présenté comme CC BY-NC-SA 4.0 : pas d'usage commercial du **texte** | Aucun passage n'est recopié ; les fiches reformulent des faits et citent l'ouvrage. À confirmer pour une vente, ou remplacer par des sources sans clause NC |
| StatPearls et manuel d'anatomie de l'université d'État de Washington (faits reformulés, cités sur chaque fiche), InformedHealth.org, Smithsonian (fiche sur le squelette), Kenhub, TeachMeAnatomy, Radiopaedia, tables Texas Tech, atlas de l'Université de Washington | Contenus protégés | Consultés pour comparer des faits, seulement cités par un lien |
| Human Reference Atlas | CC BY 4.0 | Vente permise avec mention |
| Voix Kokoro, base SIWIS | Apache 2.0 et CC BY 4.0 | Vente permise avec mention |
