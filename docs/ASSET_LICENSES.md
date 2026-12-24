# Licences
Aucune ressource redistribuée dans l’archive. `unreal/Tools/telecharger_donnees.bat` télécharge BodyParts3D 4.0 (PART-OF) sur le poste, sans vérification par empreinte de référence (empreintes notées dans provenance.txt).

- BodyParts3D : CC BY 4.0 selon https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html (page datée du 27/02/2025).
  Attribution : « BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International ».
  Vérifier aussi les mentions contenues dans les fichiers téléchargés.
- Z-Anatomy, Terminologia Anatomica : non vérifiés.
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
- Organes en détail : Human Reference Atlas (HuBMAP, NIH), corps masculin v2.0, CC BY 4.0,
  https://github.com/hubmapconsortium/ccf-releases (v2.0/models/3d-vh-m-united.glb.zip). Visible Human (NLM) et atlas
  cérébral Allen. Modifications : quantification, retrait de triangles redondants, gros vaisseaux recoupés près du
  cœur, couleurs et grain illustratifs, noms français.
- Anatomie féminine : Human Reference Atlas, corps féminin v2.0 (`v2.0/models/3d-vh-f-united.glb.7z`, même dépôt).
  Licence CC BY 4.0 lue dans les fiches officielles `v2.0/markdown/ref-organs/3d-vh-f-*.md` (utérus, ovaires, sein,
  placenta, bassin) le 24/12/2026. Auteurs : Kristen Browne, Heidi Schlehlein. DOI : HBM228.JBNJ.299 (utérus),
  HBM378.VWZG.633 et HBM989.SNHP.535 (sein), HBM796.CQJZ.982 (placenta), HBM427.CCRP.887 (bassin).
- Corps féminin (`assets/anatomy/female/`) : le même fichier `3d-vh-f-united.glb`, CC BY 4.0. Modifications :
  maillages simplifiés (de 5,4 à 1,7 million de triangles), recentrage pieds au sol, placenta retiré, classement par
  système, couleurs illustratives, noms français, côtés corrigés.
- Application Windows (`desktop/`) : Electron 45 (MIT) et Chromium (licences jointes à l'application :
  `LICENSE.electron.txt`, `LICENSES.chromium.html`) ; installateur NSIS (licence zlib).
- **Manuel OpenStax *Anatomy and Physiology 2e* : licence CC BY-NC-SA 4.0 (pas d'usage commercial)**, constatée le
  24/12/2026 dans son dépôt officiel. Les fiches n'en reprennent que des faits, reformulés en français et cités ;
  aucun texte, tableau ni image n'est copié. À faire confirmer par un juriste avant de proposer une offre payante.
- Fiches de muscles (`content/lexique/muscles_fr.txt`) : d'après H. Gray, *Anatomy of the Human Body*, 1918, domaine
  public, lu sur les pages theodora.com citées dans chaque fiche (consultées le 24/12/2026). Traduction rédigée pour
  ce projet. La mise en page et les ajouts du site lu ne sont pas repris.
- Textes de physiologie : faits de l'ouvrage OpenStax (ci-dessus), reformulés et cités.
- Essais de réalité virtuelle : IWER (Meta, licence MIT), installé à part pour les essais, non redistribué.
- Bibliothèques : three.js 0.170.0, three-mesh-bvh 0.8.3, meshoptimizer 1.3.0, qrcode-generator 2.0.4 (MIT).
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
