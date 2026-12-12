# Questions ouvertes

Exigences du sujet ([sujet.md](sujet.md)) qu'aucune tâche de la [répartition](repartition.md) ne couvre, et écarts entre le sujet, la répartition et le code déjà écrit. Rien n'est décidé ici : chaque point est à discuter en équipe. Une fois tranché, on note la décision sous le point, ou on le reporte dans la répartition.

## Manques identifiés

Exigences du sujet qui n'apparaissent dans aucune tâche de la répartition. À attribuer.

| Manque | Référence | Proposition |
| --- | --- | --- |
| Les commentaires sont du texte brut, **échappé à l'affichage** | § 3.2 | ✅ fait (feat/journeys) : `content` brut et `contentHtml` échappé par `escapeHtml` |
| **Tags** : la liste v2 doit les renvoyer, mais aucune tâche ne les crée ni ne les associe aux carnets | § 3.3 | ✅ fait (feat/journeys) : champ `tags` du carnet (liste JSON), à la création et à la modification, comme dans l'exemple de `framework.md` ; tags inconnus créés à la volée |
| **Application de `schema.sql`** à la base, en local et en production | § 2.12 | C (docker-compose) |
| **Compte administrateur** : sans lui, les rôles et le 403 ne peuvent pas être démontrés | § 3.1, § 6 | ✅ fait (PR #11) : commande SQL dans le README, route `GET /admin/users` |
| **Déconnexion** : rien à coder (le client abandonne le jeton), mais à documenter | § 3.1 | ✅ fait : documentée dans le README et `_docs/framework.md` |
| **Pagination de `GET /admin/users`** : `limit` au-delà de 100 était refusé (422), alors que le § 3.4 demande de le ramener au maximum | § 3.4 | ✅ corrigé (feat/journeys) : ramené à 100 |
| **Mot de passe jamais journalisé** : la journalisation ne doit pas écrire le corps des requêtes | § 2.9 | C |
| **README vérifié** : déploiement, justification écrite d'une éventuelle directive `@ts-expect-error` | § 2.11, § 6 | tous |
| Bonus **programmation fonctionnelle** (1 point), non attribué | § 4.3 | à décider |

## Points à trancher en équipe

Écarts ou ambiguïtés entre l'énoncé, cette répartition et le code déjà écrit. Rien n'est décidé : chaque point est à discuter ensemble.

1. **`@vitest/coverage-v8` n'est pas dans la liste des dépendances autorisées** (§ 5.2, malus de −3). L'énoncé exige pourtant un seuil de couverture bloquant (§ 2.10), que `vitest` seul ne fournit pas. La validation écrite du formateur (étape 0) est donc indispensable.
2. **Flux d'événements : socle ou bonus ?** Le § 2.3 demande qu'un contrôleur puisse répondre en « XML, HTML, texte brut, ou un flux d'événements ». La répartition ne prévoit le SSE qu'en bonus (§ 4.1). Il faut au minimum vérifier que le socle laisse cette porte ouverte.
3. **Inscription avec un courriel déjà pris** (§ 3.1) : l'énoncé demande un conflit qui « ne révèle pas si le compte existe déjà », alors qu'un statut 409 le révèle en lui-même. Deux lectures : 409 avec un message générique, ou réponse identique dans tous les cas. **Tranché (PR #11)** : 409 `REGISTRATION_FAILED`, message « Registration failed » qui ne cite ni le courriel ni la raison ; le mot de passe est haché avant de consulter la base, pour un temps de réponse identique. Limite assumée : le statut 409 lui-même indique qu'un compte existe.
4. **Carnet d'une autre utilisatrice : 404 ou 403 ?** Le § 2.9 impose 404 « et non 403 » pour ne pas révéler l'existence d'une ressource ; le § 3.2 parle d'un « accès refusé, et non une information sur l'existence ». Une seule règle à fixer pour toute l'API. **Tranché (Mathis, feat/journeys)** : 404 dans tous les cas. Un carnet privé d'une autre personne est invisible (404 en lecture comme en écriture), et modifier ou supprimer le carnet public d'une autre personne répond aussi 404.
5. **Gestionnaire d'erreurs central attribué deux fois** : il figure dans les tâches de C, mais le kernel le fait déjà (message générique en production compris).
6. **Middlewares configurables depuis la configuration** (§ 2.5) : le type `Config` prévoit la limite de débit, mais rien pour la compression (taille minimale) ni la journalisation.
7. **En-têtes de sécurité** : ils font partie de la configuration, mais leurs valeurs sont fixées dans le code et ne se règlent pas depuis l'environnement. À confirmer comme suffisant pour le § 2.9.
8. **Conversions forcées internes** : l'énoncé (§ 2.11) vise les types exposés à un tiers, pas le code interne, mais un examinateur pourrait les relever. Il y en a deux :
   - dans le kernel : `server.address() as AddressInfo` (`packages/framework/src/core/kernel.ts`) ;
   - dans le validateur : `output as ObjectOutput<S>` à la fin de `ObjectSchema.check()` (`packages/framework/src/validation/object.ts`). TypeScript ne peut pas déduire le type d'un objet construit par une boucle sur ses clés ; chaque clé vient d'être validée par son propre schéma, et un commentaire l'explique. Pour le développeur qui utilise le framework, `parse()` renvoie un type exact, sans aucune conversion de son côté.
9. **Version de Node.js différente selon l'environnement** : l'image de production (`node:24-trixie-slim` dans le `Dockerfile`) et la CI (`node-version: 24`) utilisent Node 24, `package.json` accepte toute version à partir de 24 (`engines: >=24`), mais certains postes de développement tournent en Node 26. Une fonction propre à Node 26 marcherait en local et casserait en CI et en production. Deux options : tout le monde développe en Node 24 (par exemple avec `nvm`), ou tout le projet passe en Node 26 (`Dockerfile`, CI, `engines`).
10. **Version de PostgreSQL différente entre le développement et la production** : le README fait lancer la base de développement en PostgreSQL 19 (`postgres:19`), alors que l'image de production (`apps/api/database/Dockerfile`, utilisée par `docker-compose.yml`) part de PostgreSQL 17 (`postgres:17-alpine`). Développer sur une version et déployer sur une autre peut masquer des différences de comportement. Deux options : tout le monde en 17 (changer l'image du README), ou tout le projet en 19 (changer le `Dockerfile` de la base, et le chemin du volume dans `docker-compose.yml` : `/var/lib/postgresql` au lieu de `/var/lib/postgresql/data` à partir de PostgreSQL 18).
11. **`@types/pg` et `@types/jsonwebtoken` rangés en développement** : le sujet (§ 5.2) les classe dans la colonne « Production », alors que `packages/framework/package.json` les déclare en `devDependencies`. Ce sont des fichiers de types, utiles seulement à la compilation : les mettre en `devDependencies` est l'usage normal, et ils restent dans la liste autorisée. À confirmer avec le formateur si le classement du sujet est une exigence ou une simple présentation.
12. **Image de couverture d'un carnet privé** : le service de fichiers (`serveUpload`) sert tout le répertoire de téléversement à quiconque connaît le nom du fichier. Ce nom est généré au hasard (UUID), donc impossible à deviner, mais il reste visible par toute personne qui a vu le carnet un jour, et il ne change pas si le carnet redevient privé. Deux options : laisser les fichiers publics (nom impossible à deviner, comme beaucoup de services d'hébergement d'images), ou servir la couverture par une route du carnet qui applique la même règle d'accès que son détail (404 si le carnet est privé et n'appartient pas à la personne connectée). Concerne la fonctionnalité des carnets (C) ; les avatars (B) peuvent rester publics.
