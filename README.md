# Anatomia MD

Atlas anatomique 3D en français : corps masculin (2 456 pièces), corps féminin composite, incomplet (1 007 pièces), 15 ensembles d'organes, 7 régions en détail,
coupes, atlas de tranches nommées, sonde de profondeur, dissection, physiologie illustrée, fiches sur chaque structure (rédigées par une IA, non relues), repères mesurés et voisins, recherche dans le texte, fiches imprimables, exercices, cours, classe en direct, examens notés, réalité virtuelle et
augmentée, rendu classique, holographique ou rayons X.

Outil d'enseignement en préparation : **contenu non validé par un anatomiste, aucun usage clinique.**

## Démarrer

    npm ci
    npm run dev        # construit le site puis le sert sur http://localhost:8765
    npm test           # serveur et contenu
    npm run classe     # classe en direct sur le réseau local (après npm run build)

Node 22 ou plus. Aucune variable d'environnement n'est nécessaire (comptes et paiement désactivés par défaut).

## Le dépôt

    web/        sources du site (web/src)
    desktop/    application Windows et son installateur
    server/     fonction serveur (comptes, organes de l'offre payante) ; api/ est son point d'entrée Vercel
    content/    textes et noms français : la référence
    assets/     modèles 3D prêts à l'emploi
    scripts/    construction du site, serveur d'essai, préparation des modèles
    tests/      essais unitaires et essais dans un navigateur
    docs/       documentation
    unreal/     application Unreal (première version, évolue à part)
    supabase/   schéma de la base de données des comptes

`public/` (site) et `dist/` (version hors ligne) sont construits : ils ne sont pas versionnés.

## Documentation

- [Reprendre le projet](docs/REPRENDRE.md) : essayer, publier, ajouter une fonction
- [Architecture](docs/ARCHITECTURE.md)
- [Mise en ligne et offres](docs/MISE_EN_LIGNE.md)
- [État réel](docs/PROJECT_STATUS.md) · [Validation médicale](docs/MEDICAL_VALIDATION.md) ·
  [Licences](docs/ASSET_LICENSES.md) · [Performances](docs/PERFORMANCE_BENCHMARKS.md)

Modèles : BodyParts3D (CC BY-SA 2.1 JP), Z-Anatomy (CC BY-SA 4.0) et Human Reference Atlas (CC BY 4.0).
