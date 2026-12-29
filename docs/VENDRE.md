# Avant de vendre : ce qui bloque, ce qui aide
État au 29/12/2026. Ce n'est pas un avis juridique : faire confirmer les points de droit.

## Bloquant
| Point | Pourquoi | Qui |
|---|---|---|
| Faire relire les textes | Aucun texte n'a été relu par un professionnel de santé ni par un enseignant. L'application et la page de présentation le disent : c'est la première question d'un établissement. Dossier prêt : `scripts/relecture/dossier.cjs`, `relecture_noms.csv`, mode relecture | Un anatomiste ou un médecin, un enseignant par niveau |
| Licence d'OpenStax | Ses pages se contredisent : la préface du livre annonce CC BY 4.0 (vente permise), l'aide du site CC BY-NC-SA (vente interdite). Nos fiches reprennent des faits, réécrits en français, pas le texte ; le risque dépend de la lecture qu'on en fait. Écrire à OpenStax et garder la réponse, ou changer de source | Vous, puis un juriste |
| Licence des modèles | BodyParts3D est en CC BY-SA 2.1 Japon : vendre est permis, à condition de citer la source et de laisser les modèles modifiés sous la même licence. Un client pourra donc les copier. On vend l'application, les cours, le service, pas l'exclusivité des modèles | Un juriste |
| Mentions légales, confidentialité, conditions de vente | Champs « à compléter », rien n'est relu. Des noms d'élèves passent par l'examen en classe : prévoir la question du RGPD | Vous, puis un juriste |
| Structure pour facturer | Un établissement paie sur facture, souvent par bon de commande | Vous |
| Hébergement | L'offre gratuite de Vercel exclut l'usage commercial : passer à l'offre payante, ou ne livrer que l'application installée | Vous |

## Avant un vrai déploiement
- **Signer l'installateur Windows** : sans certificat, Windows affiche un avertissement et beaucoup de postes d'établissement le bloquent.
- **iPhone et iPad** : compte développeur Apple, puis signature ou App Store.
- **Android** : compte Google Play, ou installation directe du fichier signé.
- **Essayer sur les machines du client** : PC de salle sans carte graphique, tablette, réseau de l'établissement.
- **Essayer avec des élèves** : aucun niveau ne l'a encore été.

## Ce qui est prêt
- `presentation.html` : la page à envoyer. Compléter le contact ; retirer la ligne « noindex » pour la rendre visible des moteurs de recherche.
- `#vitrine` : la démonstration automatique, pour un salon ou un écran d'accueil.
- Codes établissement et abonnements : codés, éteints, jamais essayés avec de vrais comptes (`MISE_EN_LIGNE.md`).

## Par où commencer
1. Un établissement pilote par niveau, gratuit, contre un retour écrit et l'autorisation de le citer.
2. La relecture, en commençant par les textes les plus vus : primaire (47 fiches), collège (80), laboratoires du lycée.
3. Ensuite seulement, un prix : les retours des pilotes diront lequel.

## À ne pas écrire
« Validé médicalement », « conforme aux programmes », « certifié », un nombre d'images par seconde non mesuré, ou un avis d'utilisateur qui n'existe pas.
