# Les routes de l'API et le versionnement v1 / v2

| Auteur | Date | Catégorie |
| --- | --- | --- |
| Adrien | 2026-12-13 | API |

**En bref** : l'API compte 19 routes. Les 10 routes des carnets existent aussi en v2 (`/v2/journeys`…) ; seules la liste et le détail changent de forme. Le versionnement permet de faire évoluer l'API sans casser les clients : l'ancienne forme reste en v1, la nouvelle vit à côté en v2.

## Explication

### Pourquoi des versions ?

Une application qui utilise l'API (site, application mobile) attend une forme précise de réponse. Si on renomme ou supprime un champ, elle plante. Avec le versionnement, l'ancienne forme reste en `/v1`, la nouvelle est en `/v2`, et **les deux vivent en même temps** (sujet, § 2.4).

### Quand faut-il une nouvelle version ?

| Changement | Casse les clients ? | Nouvelle version ? |
| --- | --- | --- |
| **Ajouter** un champ dans la réponse | Non : un client ignore ce qu'il ne connaît pas | En général non |
| Ajouter un **en-tête** de réponse | Non | Non |
| Ajouter un paramètre **facultatif** (`?sort=`) | Non | Non |
| **Renommer** ou **supprimer** un champ | Oui | **Oui** |
| **Changer le type** d'un champ (`"12"` devient `12`) | Oui | **Oui** |
| Rendre **obligatoire** un champ d'entrée | Oui | **Oui** |
| Changer la **structure** (un tableau devient un objet) | Oui | **Oui** |

### Dans notre projet

- **Version par défaut : v1** (`API_DEFAULT_VERSION=v1` dans `.env`). Une route sans préfixe est servie en v1 : `/journeys` et `/v1/journeys` donnent la même chose.
- **Seules les 10 routes des carnets** existent en v2. Les 9 autres n'existent qu'en v1 : `/v2/health` renvoie 404.
- **Seules 2 routes changent vraiment** : la liste et le détail des carnets. Les 8 autres sont identiques, mais déclarées en v2 pour qu'un client v2 fasse tout son parcours en `/v2/...`.
- **Pourquoi la v2 ne fait qu'ajouter des champs ?** Ajouter un champ ne demande pas de nouvelle version, mais le sujet l'impose comme démonstration (§ 3.3) : une forme **réduite et économe** en v1 pour afficher une liste vite, une forme **détaillée et plus coûteuse** en v2 (plus de requêtes en base). Le client choisit selon son besoin.

| Route | v1 (forme réduite) | v2 (forme détaillée) |
| --- | --- | --- |
| `GET /journeys` (liste) | `id`, `title`, `summary`, `createdAt`, `stepsCount` | la même chose, plus `author`, `coverUrl`, `tags`, `updatedAt` |
| `GET /journeys/{journeyId}` (détail) | le carnet et ses `steps` | la même chose, plus `tags` et les 20 premiers `comments`, en un seul appel |

### Côté code

Dans [`routes/journeys.ts`](../../apps/api/src/routes/journeys.ts), une même fonction déclare les routes, et on lui passe les contrôleurs de liste et de détail propres à chaque version :

```ts
Route.group({ version: 'v1' }, () => journeyRoutes(listV1, showV1))
Route.group({ version: 'v2', name: 'v2.' }, () => journeyRoutes(listV2, showV2))
```

Le framework expose la version résolue au contrôleur (`ctx.version`), et la génération d'URL inclut la version (`/v2/journeys/12`). Mettre la version dans l'URL est un choix : certaines API la passent dans un en-tête (`Accept`), mais l'URL est plus simple à tester.

### Les 19 routes

Accès :

- **public** : sans jeton ;
- **public ou connecté** : sans jeton, on ne voit que les carnets publics ; avec un jeton, on voit aussi ses carnets privés ;
- **connecté** : 401 sans jeton valide ;
- **propriétaire** : connecté, et le carnet doit être le sien, sinon 404 ;
- **admin** : 401 sans jeton, 403 avec le rôle « user ».

| # | Méthode | Route | Accès | Rôle | Versions |
| --- | --- | --- | --- | --- | --- |
| 1 | GET | `/health` | public | État de l'API | v1 |
| 2 | GET | `/metrics` | public | Métriques des requêtes | v1 |
| 3 | GET | `/uploads/{path*}` | public | Fichiers téléversés (avatars, images) | v1 |
| 4 | POST | `/auth/register` | public | Inscription | v1 |
| 5 | POST | `/auth/login` | public (3 essais par 10 min) | Connexion, renvoie le jeton | v1 |
| 6 | GET | `/me` | connecté | Mon profil | v1 |
| 7 | PATCH | `/me` | connecté | Modifier mon profil | v1 |
| 8 | PUT | `/me/avatar` | connecté, en multipart | Envoyer ou remplacer mon avatar | v1 |
| 9 | GET | `/admin/users` | admin | Liste des comptes (100 par page au maximum) | v1 |
| 10 | GET | `/journeys` | public ou connecté | Liste des carnets (filtres, recherche, tri, pagination) | **v1 et v2, la forme change** |
| 11 | GET | `/journeys/{journeyId}` | public ou connecté | Détail d'un carnet | **v1 et v2, la forme change** |
| 12 | POST | `/journeys` | connecté, en multipart | Créer un carnet | v1 et v2, identiques |
| 13 | PATCH | `/journeys/{journeyId}` | propriétaire | Modifier mon carnet | v1 et v2, identiques |
| 14 | DELETE | `/journeys/{journeyId}` | propriétaire | Supprimer mon carnet | v1 et v2, identiques |
| 15 | POST | `/journeys/{journeyId}/steps` | propriétaire, en multipart | Ajouter une étape | v1 et v2, identiques |
| 16 | PATCH | `/journeys/{journeyId}/steps/{stepId}/position` | propriétaire | Changer l'ordre d'une étape | v1 et v2, identiques |
| 17 | GET | `/journeys/{journeyId}/comments` | public ou connecté | Commentaires d'un carnet | v1 et v2, identiques |
| 18 | POST | `/journeys/{journeyId}/comments` | connecté | Commenter | v1 et v2, identiques |
| 19 | DELETE | `/journeys/{journeyId}/comments/{commentId}` | auteur du commentaire | Supprimer un commentaire (suppression logique) | v1 et v2, identiques |

**Total** : 19 routes, dont 10 aussi en v2, soit 29 déclarations. Par méthode : 8 GET, 5 POST, 3 PATCH, 1 PUT et 2 DELETE.

**PATCH ou PUT ?** PATCH modifie **une partie** d'une ressource (seuls les champs envoyés changent). PUT la **remplace entièrement** : c'est le cas de l'avatar.

**Suppression logique** : un commentaire supprimé reçoit une date dans `deleted_at` et n'apparaît plus, mais reste en base.

**Pas de route de déconnexion** : le jeton JWT n'est pas stocké côté serveur. Le client l'oublie, et il expire de lui-même au bout de `JWT_EXPIRES_IN` secondes (3600 par défaut, soit 1 heure), sans prolongation si l'utilisateur est actif. Voir [JWT et mots de passe](jwt-et-mots-de-passe.md).

## Dans notre projet

- Les routes : [`apps/api/src/routes/`](../../apps/api/src/routes/) (`status.ts`, `accounts.ts`, `uploads.ts`, `journeys.ts`).
- Les contrôleurs v1 et v2 : `listV1`, `listV2`, `showV1`, `showV2` dans [`controllers/journeys.ts`](../../apps/api/src/controllers/journeys.ts).
- Le registre de routes et la résolution des versions : [`routing/router.ts`](../../packages/framework/src/routing/router.ts).
- Sujet : [§ 2.4](../sujet.md) (versionnement du framework), [§ 3.3](../sujet.md) (versionnement appliqué au métier).

## Questions possibles en soutenance

**À quoi sert le versionnement ?**
À faire évoluer l'API sans casser les clients existants : l'ancienne forme reste disponible en v1 pendant que la nouvelle vit en v2.

**Que renvoie `GET /journeys` sans préfixe de version ?**
La forme v1, car la version par défaut est `v1` (`API_DEFAULT_VERSION`). C'est la même route que `/v1/journeys`.

**Ajouter un champ à une réponse oblige-t-il à créer une v2 ?**
En général non : un client ignore les champs qu'il ne connaît pas. Une nouvelle version est nécessaire quand on renomme, supprime ou change le type d'un champ. Notre v2 ajoute des champs parce que le sujet le demande comme démonstration, et parce que la forme détaillée coûte plus cher.

**Que répond l'API si je modifie le carnet de quelqu'un d'autre ?**
404, pas 403 : on ne révèle pas que le carnet existe.

**Pourquoi n'y a-t-il pas de route de déconnexion ?**
Le serveur ne garde pas de session : le jeton contient tout. Le client l'oublie, et il expire de lui-même.

## Pour aller plus loin

- [MDN : méthodes de requête HTTP](https://developer.mozilla.org/fr/docs/Web/HTTP/Methods) : GET, POST, PUT, PATCH, DELETE.

## Compris par

Chacun coche sa case quand il a lu la fiche et qu'il saurait l'expliquer.

- [ ] Adrien
- [ ] Allan
- [ ] Mathis

## Quiz réussi par

Coché par Claude Code quand le membre obtient 10/10 au quiz de cette fiche (voir [`_quiz.md`](_quiz.md)).

- [ ] Adrien
- [ ] Allan
- [ ] Mathis
