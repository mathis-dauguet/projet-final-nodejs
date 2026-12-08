# Framework Node.js — carnet de voyage partagé

Framework HTTP écrit from scratch en TypeScript (`packages/framework`) et API métier construite uniquement avec lui (`apps/api`).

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

En attendant le `docker-compose.yml`, la base se lance avec un simple conteneur. Toutes les commandes se lancent depuis la racine du projet.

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
| `POST` | `/auth/register` | `auth.register` | public | 🚧 501 |
| `POST` | `/auth/login` | `auth.login` | public | 🚧 501 |
| `GET` | `/me` | `me.show` | jeton (401 sinon) | 🚧 501 |
| `PATCH` | `/me` | `me.update` | jeton (401 sinon) | 🚧 501 |
| `PUT` | `/me/avatar` | `me.avatar` | jeton (401 sinon), corps multipart | 🚧 501 |
| `GET` | `/uploads/{path*}` | `uploads.show` | public | ✅ |

🚧 501 : la route existe, avec son nom et ses middlewares, mais son contrôleur répond `501 NOT_IMPLEMENTED` en attendant d'être écrit. Pas de route de déconnexion : le client abandonne son jeton, l'expiration fait le reste (§ 3.1).

## Base de données

Schéma : [apps/api/database/schema.sql](apps/api/database/schema.sql) (users, journeys, steps, comments, tags). Suppression logique via `deleted_at`.

L'API accède à la base avec le Query Builder du framework (`db`, dans [apps/api/src/database.ts](apps/api/src/database.ts)) : lecture, écriture, transactions et résultats vérifiés sont décrits dans [`_docs/framework.md`, section « Base de données »](_docs/framework.md#base-de-données). L'API vérifie que la base répond au démarrage : elle doit tourner avant `npm run dev`.

## Déploiement

L'application est hébergée sur **Coolify**, à partir de [`docker-compose.yml`](docker-compose.yml) :

| Service | Rôle |
| --- | --- |
| `db` | PostgreSQL 17, avec le schéma intégré à l'image ([`apps/api/database/Dockerfile`](apps/api/database/Dockerfile)) et joué à la création du volume. Aucun port publié, réseau interne sans accès extérieur, données dans le volume nommé `pgdata`. |
| `api` | L'image de production du `Dockerfile` : sortie de rolldown seulement, utilisateur non-root, contrôle de santé sur `/health`. Fichiers téléversés dans le volume `uploads`. Aucun port publié. |

Le HTTPS n'est pas dans le dépôt : c'est le reverse proxy de Coolify (Traefik) qui sert le nom de domaine, avec un certificat Let's Encrypt renouvelé automatiquement, puis transmet les requêtes à l'API.

Dans Coolify :

1. Nouvelle ressource depuis le dépôt GitHub, type **Docker Compose**, fichier `docker-compose.yml`.
2. Variables d'environnement : `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` et `JWT_SECRET` (obligatoires, générées avec `openssl rand -hex 24` et `openssl rand -hex 32`), plus les réglages facultatifs de `.env.example`.
3. Domaine du service `api` : `https://<nom-de-domaine>:3000` (le `:3000` indique le port du conteneur ; le public passe par le port 443).

- Les secrets manquants sont refusés avant tout démarrage (`JWT_SECRET is required`).
- `TRUST_PROXY=true` est forcé : derrière le proxy, l'IP du client est lue dans `X-Forwarded-For`.
- `restart: unless-stopped` relance les conteneurs après un plantage ou un redémarrage du serveur.
- L'arrêt est gracieux : SIGTERM, l'API termine les requêtes en cours, ferme la base et sort avec le code 0 (délai maximal : 30 s).

Pour vérifier en local que tout démarre comme sur Coolify (`--wait` échoue si un service n'est pas en bonne santé) :

```bash
docker compose up -d --build --wait
docker compose exec api node -e "fetch('http://127.0.0.1:3000/health').then(r => r.text()).then(console.log)"
docker compose down
```

État et métriques : `GET /health` et `GET /metrics` (requêtes par statut, dont les 429, réponses compressées, temps de réponse par route).
