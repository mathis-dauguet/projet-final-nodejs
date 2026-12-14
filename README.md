# Framework Node.js — carnet de voyage partagé

Framework HTTP écrit from scratch en TypeScript (`packages/framework`) et API métier construite uniquement avec lui (`apps/api`).

production url : https://nodejs-pp.mathisdauguet.fr/

La documentation du projet est dans [`_docs/`](_docs/) :

- [`_docs/sujet.md`](_docs/sujet.md) — l'énoncé du projet, remis en forme depuis le [PDF](_docs/carnet-voyage.pdf), qui fait foi ;
- [`_docs/repartition.md`](_docs/repartition.md) — qui fait quoi ;
- [`_docs/questions-ouvertes.md`](_docs/questions-ouvertes.md) — exigences non attribuées et points à trancher en équipe ;
- [`_docs/conventions.md`](_docs/conventions.md) — langues, branches, commits, PR ;
- [`_docs/framework.md`](_docs/framework.md) — utilisation du framework, avec des exemples ;
- [`_docs/connaissances/`](_docs/connaissances/README.md) — une fiche par notion apprise, pour que toute l'équipe puisse l'expliquer en soutenance.

## Installation

### Prérequis

- **Node.js 24 ou plus** (`node -v`) et **npm** (fourni avec Node) ;
- **Docker** (Docker Desktop sous Windows / macOS), pour la base PostgreSQL. Sous Windows avec WSL, activer l'intégration dans Docker Desktop (_Settings → Resources → WSL integration_), sinon la commande `docker` est introuvable dans le terminal WSL ;
- **openssl**, pour générer les secrets (présent par défaut sous Linux, macOS et WSL).

### 1. Récupérer le projet et installer les dépendances

```bash
git clone git@github.com:mathis-dauguet/projet-final-nodejs.git
cd projet-final-nodejs
npm install
```

`npm install` installe les dépendances de tous les paquets du monorepo (`packages/*` et `apps/*`) et relie `apps/api` au paquet `framework` local : une modification du framework est visible tout de suite dans l'API.

### 2. Créer le fichier `.env`

```bash
cp .env.example .env
openssl rand -hex 24   # à coller dans POSTGRES_PASSWORD
openssl rand -hex 32   # à coller dans JWT_SECRET (32 caractères minimum)
```

Puis, dans `.env`, écrire `DATABASE_URL` en toutes lettres avec les mêmes valeurs que `POSTGRES_USER`, `POSTGRES_PASSWORD` et `POSTGRES_DB` :

```env
DATABASE_URL=postgres://udbcarnet:<le mot de passe généré>@localhost:5432/dbcarnet_voyage
```

Deux pièges à éviter dans le `.env` :

- il ne remplace pas les noms de variables : `postgres://POSTGRES_USER:POSTGRES_PASSWORD@…` est lu tel quel, il faut écrire les valeurs elles-mêmes ;
- pas de guillemets autour des valeurs : Node les retire, mais `docker run --env-file` les garde dans la valeur (la base s'appellerait `"dbcarnet_voyage"`, guillemets compris).

Le `.env` contient des secrets : il est ignoré par Git et ne doit jamais être commité. Au démarrage, l'API refuse de se lancer si une valeur manque ou est invalide, et le message nomme la valeur fautive.

### 3. Lancer PostgreSQL dans Docker

Pour lancer PostgreSQL seul, sans démarrer l'API ni la pile d'observabilité, utilise un simple conteneur. Toutes les commandes se lancent depuis la racine du projet.

```bash
# Créer et démarrer le conteneur (à faire une seule fois)
docker run -d --name carnet-voyage-db \
  --env-file .env \
  -p 127.0.0.1:5432:5432 \
  -v carnet-voyage-pgdata:/var/lib/postgresql \
  postgres:19

# Attendre que la base accepte les connexions
until docker exec carnet-voyage-db pg_isready -h 127.0.0.1 -q; do sleep 1; done

# Créer les tables (rejouable sans risque)
docker exec -i carnet-voyage-db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
  < apps/api/database/schema.sql
```

- `--env-file .env` transmet `POSTGRES_USER`, `POSTGRES_PASSWORD` et `POSTGRES_DB` au conteneur ;
- `-p 127.0.0.1:5432:5432` n'ouvre le port que sur ta machine ;
- `-v carnet-voyage-pgdata:…` range les données dans un volume nommé : elles survivent à l'arrêt du conteneur.

Pour arrêter et relancer la base :

```bash
docker stop carnet-voyage-db    # arrêter (les données sont conservées)
docker start carnet-voyage-db   # relancer
```

Pour repartir de zéro (supprime toutes les données) :

```bash
docker rm -f carnet-voyage-db
docker volume rm carnet-voyage-pgdata
```

Si le port 5432 est déjà pris (un PostgreSQL installé sur la machine), remplacer `127.0.0.1:5432:5432` par `127.0.0.1:5433:5432` et mettre `5433` dans `DATABASE_URL`.

Le mot de passe n'est lu qu'à la **création** du volume. Si tu changes `POSTGRES_PASSWORD` dans `.env` après coup, il faut repartir de zéro.

#### Visualiser la base avec Adminer (facultatif)

[Adminer](https://www.adminer.org/) est une interface web pour parcourir les tables, modifier des lignes et lancer des requêtes SQL, comme phpMyAdmin. C'est un outil de développement : il ne fait pas partie du déploiement.

```bash
# Un réseau Docker pour qu'Adminer joigne la base par son nom (à faire une seule fois)
docker network create carnet-voyage-net
docker network connect carnet-voyage-net carnet-voyage-db

# Créer et démarrer Adminer (à faire une seule fois)
docker run -d --name carnet-voyage-adminer \
  --network carnet-voyage-net \
  -p 127.0.0.1:8080:8080 \
  adminer
```

Ouvrir ensuite <http://localhost:8080> et se connecter avec :

| Champ           | Valeur                                    |
| --------------- | ----------------------------------------- |
| Système         | **PostgreSQL** (MySQL est choisi par défaut) |
| Serveur         | `carnet-voyage-db`                        |
| Utilisateur     | la valeur de `POSTGRES_USER`              |
| Mot de passe    | la valeur de `POSTGRES_PASSWORD`          |
| Base de données | la valeur de `POSTGRES_DB`                |

Le serveur est `carnet-voyage-db` et non `localhost` : Adminer tourne dans son propre conteneur, où `localhost` désigne Adminer lui-même. Sur le réseau `carnet-voyage-net`, Docker résout le nom d'un conteneur vers son adresse. L'API lancée avec `npm run dev` tourne, elle, sur la machine : elle passe par `localhost:5432`.

Pour démarrer et arrêter la base et Adminer les jours suivants :

```bash
docker start carnet-voyage-db carnet-voyage-adminer
docker stop carnet-voyage-adminer carnet-voyage-db
```

Après avoir recréé la base (« repartir de zéro »), la rebrancher sur le réseau avec `docker network connect carnet-voyage-net carnet-voyage-db`. Pour supprimer Adminer : `docker rm -f carnet-voyage-adminer`, puis `docker network rm carnet-voyage-net`.

### 4. Lancer l'API

La base doit tourner (section 3) : au démarrage, l'API vérifie qu'elle répond et refuse de démarrer sinon (`connect ECONNREFUSED 127.0.0.1:5432`).

```bash
npm run dev
```

L'API écoute sur `http://localhost:3000` et redémarre à chaque modification d'un fichier. Pour vérifier qu'elle répond :

```bash
curl -i http://localhost:3000/health
# HTTP/1.1 200 OK
# {"status":"ok"}
```

`Ctrl+C` arrête l'API proprement.

### 5. Avant chaque pull request

```bash
npm run check
```

La CI GitHub lance les mêmes étapes : une PR dont `npm run check` échoue en local échouera aussi sur GitHub.

## Commandes

| Commande            | Rôle                                                        |
| ------------------- | ----------------------------------------------------------- |
| `npm run dev`       | lance l'API en développement (tsx, rechargement automatique) |
| `npm run typecheck` | vérification des types (`tsc --noEmit`)                     |
| `npm test`          | tests vitest, échoue sous 100 % de couverture               |
| `npm run build`     | build de production avec rolldown                           |
| `npm run check`     | les trois à la suite                                        |

## Arborescence

```
packages/framework/src
  core/         types, erreurs, sérialiseurs, configuration, pipeline, kernel
  routing/      compilation des motifs, registre de routes
  middlewares/  limitation de débit, logs, compression, CORS...
  validation/   validateur maison
  database/     Query Builder
  security/     JWT, hachage bcrypt, authentification et rôles
  files/        upload et service de fichiers
apps/api
  database/schema.sql
  src/          config, kernel, routes, contrôleurs
```

## Utilisation du framework

Le kernel, la configuration, les routes, les contrôleurs, les formats de réponse et les middlewares sont documentés, avec des exemples, dans [`_docs/framework.md`](_docs/framework.md).

## Routes de l'API

Toutes les routes répondent aussi avec le préfixe de version (`/v1/me` équivaut à `/me`). Le nom sert à générer l'URL : `Route.url('me.show')` → `/v1/me`.

| Méthode | Chemin | Nom | Accès | État |
| --- | --- | --- | --- | --- |
| `GET` | `/health` | `health` | public | ✅ |
| `GET` | `/metrics` | `metrics` | public | ✅ |
| `POST` | `/auth/register` | `auth.register` | public | ✅ |
| `POST` | `/auth/login` | `auth.login` | public, 3 essais par compte et par IP sur 10 min | ✅ |
| `GET` | `/me` | `me.show` | jeton (401 sinon) | ✅ |
| `PATCH` | `/me` | `me.update` | jeton (401 sinon) | ✅ |
| `PUT` | `/me/avatar` | `me.avatar` | jeton (401 sinon), corps multipart | ✅ |
| `GET` | `/admin/users` | `admin.users.index` | jeton et rôle `admin` (401, puis 403) | ✅ |
| `GET` | `/uploads/{path*}` | `uploads.show` | public | ✅ |
| `GET` | `/journeys` | `journeys.index` | public (jeton facultatif) | ✅ |
| `POST` | `/journeys` | `journeys.store` | jeton, JSON ou multipart | ✅ |
| `GET` | `/journeys/{journeyId}` | `journeys.show` | public si carnet public, sinon autrice seule (404) | ✅ |
| `PATCH` | `/journeys/{journeyId}` | `journeys.update` | autrice seule (404 sinon) | ✅ |
| `DELETE` | `/journeys/{journeyId}` | `journeys.destroy` | autrice seule (404 sinon) | ✅ |
| `POST` | `/journeys/{journeyId}/steps` | `journeys.steps.store` | autrice seule, JSON ou multipart | ✅ |
| `PATCH` | `/journeys/{journeyId}/steps/{stepId}/position` | `journeys.steps.move` | autrice seule | ✅ |
| `GET` | `/journeys/{journeyId}/comments` | `journeys.comments.index` | comme le carnet | ✅ |
| `POST` | `/journeys/{journeyId}/comments` | `journeys.comments.store` | jeton, carnet lisible | ✅ |
| `DELETE` | `/journeys/{journeyId}/comments/{commentId}` | `journeys.comments.destroy` | auteur du commentaire seulement (404 sinon) | ✅ |

Les routes `/journeys…` existent aussi en version 2 (`/v2/journeys…`, noms préfixés par `v2.` : `v2.journeys.index`). Seules la liste et le détail changent de forme ; voir [Carnets](#carnets).

Pas de route de déconnexion : le client abandonne son jeton, l'expiration fait le reste (§ 3.1).

### Comptes

| Route | Corps ou paramètres | Réponse |
| --- | --- | --- |
| `POST /auth/register` | JSON `{ firstName, lastName, email, password }` ; mot de passe de 8 à 72 caractères (et 72 octets au plus) | `201` et le profil. Courriel déjà pris : `409 REGISTRATION_FAILED`, sans dire pourquoi. |
| `POST /auth/login` | JSON `{ email, password }` | `200 { token, tokenType: "Bearer", expiresIn }`. Compte inexistant ou mauvais mot de passe : la même `401 INVALID_CREDENTIALS`, dans le même temps. Au 4ᵉ essai en 10 minutes : `429` avec `Retry-After`. |
| `GET /me` | en-tête `Authorization: Bearer <jeton>` | le profil |
| `PATCH /me` | JSON `{ firstName?, lastName?, displayName? }` | le profil mis à jour |
| `PUT /me/avatar` | `multipart/form-data`, champ de fichier `avatar` (JPEG, PNG ou WebP, `UPLOAD_MAX_SIZE` au plus) | le profil ; l'ancien avatar est supprimé |
| `GET /admin/users` | `?page=1&limit=20` (au-delà de 100, ramené à 100) | `{ data, total, page, limit }` |

Profil : `{ id, email, firstName, lastName, displayName, role, avatarUrl, createdAt, updatedAt }`. À l'inscription, `displayName` vaut « Prénom Nom » ; il se change ensuite librement (c'est le nom affiché une fois connecté). Le courriel est enregistré en minuscules. Le rôle n'est jamais lu dans le corps d'une requête : une inscription crée toujours un compte `user`.

### Carnets

Règles d'accès :

- **Un carnet privé n'existe que pour son autrice.** Pour toute autre personne, connectée ou non, il répond `404`, jamais `403` (§ 2.9).
- **Seule l'autrice modifie ou supprime son carnet, et ajoute ou déplace ses étapes.** Les autres reçoivent `404`, même sur un carnet public (décision d'équipe, point 4 des [questions ouvertes](_docs/questions-ouvertes.md)).
- L'autrice d'un carnet ou d'un commentaire vient du jeton. Un `authorId` envoyé dans le corps est retiré par la validation.
- Un identifiant mal formé (`/journeys/abc`) ou trop grand répond `404`, comme un identifiant inconnu.

| Route | Corps ou paramètres | Réponse |
| --- | --- | --- |
| `GET /journeys` | `?author=<id>&visibility=public\|private&q=<texte>&sort=created_at\|stepsCount\|commentsCount&limit=20&offset=0` | `{ data, total, limit, offset }`, triés par ordre décroissant. `q` cherche dans le titre et le résumé (plein texte, français). `limit` au-delà de 50 est **ramené** à 50. |
| `POST /journeys` | JSON `{ title, summary?, visibility?, tags? }`, ou `multipart/form-data` avec `title`, `summary`, `visibility` et le fichier `cover` (les tags se donnent alors avec `PATCH`) | `201` et le détail du carnet. Visibilité par défaut : `private`. |
| `GET /journeys/{id}` | | le détail (voir ci-dessous) |
| `PATCH /journeys/{id}` | JSON `{ title?, summary?, visibility?, tags? }` ; `tags` remplace tous les tags | le détail mis à jour |
| `DELETE /journeys/{id}` | | `204`, suppression logique (`deleted_at`) |
| `POST /journeys/{id}/steps` | JSON `{ title, date: "AAAA-MM-JJ", description?, position? }`, ou multipart avec le fichier `photo` | `201` et `{ data }` : toutes les étapes dans l'ordre. Sans `position`, l'étape va à la fin ; avec, les suivantes sont décalées. |
| `PATCH /journeys/{id}/steps/{stepId}/position` | JSON `{ position }` (à partir de 0 ; au-delà de la fin, ramenée à la fin) | `{ data }` : toutes les étapes dans le nouvel ordre |
| `GET /journeys/{id}/comments` | `?limit=20&offset=0` (50 au plus) | `{ data, total, limit, offset }`, du plus ancien au plus récent |
| `POST /journeys/{id}/comments` | JSON `{ content }` (texte brut, 2 000 caractères au plus) | `201` et le commentaire |
| `DELETE /journeys/{id}/comments/{commentId}` | | `204`, suppression logique : le commentaire reste en base, attaché au carnet, mais n'apparaît plus |

**Liste et carnets privés** : la liste ne montre que des carnets publics, sauf quand on filtre sur soi-même (`?author=<mon id>`), qui montre aussi ses carnets privés. Le Query Builder n'a pas de `OR` (« publics ou les miens »), et cette règle n'en a pas besoin.

**Commentaires échappés** : un commentaire est enregistré tel quel (texte brut). Chaque réponse le renvoie dans `content` (brut) et dans `contentHtml`, échappé avec `escapeHtml` du framework (`<script>` devient `&lt;script&gt;`), prêt à être inséré dans une page.

**Versions** (§ 3.3) :

| | v1 (`/journeys`, `/v1/journeys`) | v2 (`/v2/journeys`) |
| --- | --- | --- |
| Liste | `{ id, title, summary, createdAt, stepsCount }` | v1 + `author { id, displayName, avatarUrl }`, `coverUrl`, `tags`, `updatedAt` |
| Détail | carnet, `author`, `stepsCount`, `commentsCount`, `steps` triées par position | v1 + `tags` + `comments` (les 20 premiers, `{ data, total }`) |

### Créer un compte administrateur

S'inscrire normalement (`POST /auth/register`), puis donner le rôle dans la base :

```bash
# En local
echo "UPDATE users SET role = 'admin' WHERE email = 'admin@example.com';" \
  | docker exec -i carnet-voyage-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'

# En production (dans le terminal du conteneur db, sur Coolify)
psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "UPDATE users SET role = 'admin' WHERE email = 'admin@example.com'"
```

Le rôle est écrit dans le jeton : il faut **se reconnecter** pour obtenir un jeton `admin`.

## Base de données

Schéma : [apps/api/database/schema.sql](apps/api/database/schema.sql) (users, journeys, steps, comments, tags). Suppression logique via `deleted_at`.

L'API accède à la base avec le Query Builder du framework (`db`, dans [apps/api/src/database.ts](apps/api/src/database.ts)) : lecture, écriture, transactions et résultats vérifiés sont décrits dans [`_docs/framework.md`, section « Base de données »](_docs/framework.md#base-de-données). L'API vérifie que la base répond au démarrage : elle doit tourner avant `npm run dev`.

## Déploiement

L'application est hébergée sur **Coolify**, à partir de [`docker-compose.yml`](docker-compose.yml) :

| Service | Rôle |
| --- | --- |
| `db` | PostgreSQL 17, avec le schéma intégré à l'image ([`apps/api/database/Dockerfile`](apps/api/database/Dockerfile)) et joué à la création du volume. Aucun port publié, réseau interne sans accès extérieur, données dans le volume nommé `pgdata`. |
| `api` | L'image de production du `Dockerfile` : sortie de rolldown seulement, utilisateur non-root, contrôle de santé sur `/health`. Fichiers téléversés dans le volume `uploads`. Aucun port publié. |
| `loki` | Image construite depuis [`observability/loki/Dockerfile`](observability/loki/Dockerfile), configuration intégrée et journaux conservés 7 jours dans `lokidata`. Accessible uniquement sur le réseau Docker. |
| `alloy` | Image construite depuis [`observability/alloy/Dockerfile`](observability/alloy/Dockerfile), avec sa configuration intégrée. Collecte les journaux marqués des services `api`, `db` et `loki`, et les transmet à Loki. Nécessite le socket Docker de l'hôte. |

Le HTTPS n'est pas dans le dépôt : c'est le reverse proxy de Coolify (Traefik) qui sert le nom de domaine, avec un certificat Let's Encrypt renouvelé automatiquement, puis transmet les requêtes à l'API.

Dans Coolify :

1. Nouvelle ressource depuis le dépôt GitHub, type **Docker Compose**, fichier `docker-compose.yml`.
2. Variables d'environnement : `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `JWT_SECRET` et `GRAFANA_NETWORK` (obligatoires). `GRAFANA_NETWORK` est le nom du réseau Docker privé partagé avec la ressource Grafana existante. Utiliser le nom exact du réseau sur le serveur, souvent `coolify`.
3. Domaine du service `api` : `https://<nom-de-domaine>:3000` (le `:3000` indique le port du conteneur ; le public passe par le port 443).
4. Connecter également la ressource Grafana existante à ce réseau (en gardant ses réseaux actuels). Dans sa définition Compose, déclarer le réseau comme externe et l'ajouter au service Grafana, avec la même valeur de `GRAFANA_NETWORK`. Dans Grafana, ajouter une source de données **Loki** avec l'URL `http://carnet-voyage-loki:3100` et l'accès **Server/Proxy**. L'alias dédié évite les collisions avec les services Loki d'autres projets sur le réseau partagé. Loki n'a pas de port public.

- Les secrets manquants sont refusés avant tout démarrage (`JWT_SECRET is required`).
- Le réseau Docker défini par `GRAFANA_NETWORK` doit exister avant le déploiement. Dans Coolify, utilise le réseau privé auquel la ressource Grafana est connectée ; en local, crée le réseau indiqué avec `docker network create <nom-du-réseau>`.
- Alloy a besoin d'accéder au socket Docker pour découvrir et lire les journaux des conteneurs. Le montage est en lecture seule, mais ce socket donne à Alloy un accès privilégié au démon Docker : ne pas exposer Alloy ou son port d'administration hors du réseau Docker.
- Après avoir ajouté la source, ouvrir **Explore**, choisir **Loki** et rechercher les journaux de l'API avec `{service="api"}`.
- `TRUST_PROXY=true` est forcé : derrière le proxy, l'IP du client est lue dans `X-Forwarded-For`.
- `restart: unless-stopped` relance les conteneurs après un plantage ou un redémarrage du serveur.
- L'arrêt est gracieux : SIGTERM, l'API termine les requêtes en cours, ferme la base et sort avec le code 0 (délai maximal : 30 s).
- **Après une modification de `schema.sql`** : le schéma n'est joué qu'à la création du volume `pgdata`, donc une base déjà en service ne reçoit pas les changements toute seule. Une fois l'image `db` reconstruite (redéploiement), rejouer le schéma dans le terminal du conteneur `db` : `psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /docker-entrypoint-initdb.d/01-schema.sql`. Le fichier est rejouable sans risque. En local, c'est la commande « Créer les tables » de l'installation.

Pour vérifier en local que tout démarre comme sur Coolify (`--wait` échoue si un service n'est pas en bonne santé) :

```bash
docker compose up -d --build --wait
docker compose exec api node -e "fetch('http://127.0.0.1:3000/health').then(r => r.text()).then(console.log)"
docker compose down
```

État et métriques : `GET /health` et `GET /metrics` (requêtes par statut, dont les 429, réponses compressées, temps de réponse par route).
