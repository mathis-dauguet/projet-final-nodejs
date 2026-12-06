# Framework Node.js — carnet de voyage partagé

Framework HTTP écrit from scratch en TypeScript (`packages/framework`) et API métier construite uniquement avec lui (`apps/api`).

L'énoncé, la répartition du travail et les conventions de l'équipe sont dans [`_docs/`](_docs/) :

- [`_docs/sujet.md`](_docs/sujet.md) — l'énoncé du projet, remis en forme depuis le [PDF](_docs/carnet-voyage.pdf.pdf), qui fait foi ;
- [`_docs/repartition.md`](_docs/repartition.md) — qui fait quoi ;
- [`_docs/questions-ouvertes.md`](_docs/questions-ouvertes.md) — exigences non attribuées et points à trancher en équipe ;
- [`_docs/conventions.md`](_docs/conventions.md) — branches, commits, PR, dépendances autorisées.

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
DATABASE_URL=postgres://app:<le mot de passe généré>@localhost:5432/dbprojet-nodejs
```

Le `.env` contient des secrets : il est ignoré par Git et ne doit jamais être commité. Au démarrage, l'API refuse de se lancer si une valeur manque ou est invalide, et le message nomme la valeur fautive.

### 3. Lancer PostgreSQL dans Docker

En attendant le `docker-compose.yml`, la base se lance avec un simple conteneur. Toutes les commandes se lancent depuis la racine du projet.

```bash
# Créer et démarrer le conteneur (à faire une seule fois)
docker run -d --name projet-nodejs-db \
  --env-file .env \
  -p 127.0.0.1:5432:5432 \
  -v projet-nodejs-pgdata:/var/lib/postgresql \
  postgres:18

# Attendre que la base accepte les connexions
until docker exec projet-nodejs-db pg_isready -h 127.0.0.1 -q; do sleep 1; done

# Créer les tables (rejouable sans risque)
docker exec -i projet-nodejs-db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
  < apps/api/database/schema.sql
```

- `--env-file .env` transmet `POSTGRES_USER`, `POSTGRES_PASSWORD` et `POSTGRES_DB` au conteneur ;
- `-p 127.0.0.1:5432:5432` n'ouvre le port que sur ta machine ;
- `-v projet-nodejs-pgdata:…` range les données dans un volume nommé : elles survivent à l'arrêt du conteneur.

Pour arrêter et relancer la base :

```bash
docker stop projet-nodejs-db    # arrêter (les données sont conservées)
docker start projet-nodejs-db   # relancer
```

Pour repartir de zéro (supprime toutes les données) :

```bash
docker rm -f projet-nodejs-db
docker volume rm projet-nodejs-pgdata
```

Si le port 5432 est déjà pris (un PostgreSQL installé sur la machine), remplacer `127.0.0.1:5432:5432` par `127.0.0.1:5433:5432` et mettre `5433` dans `DATABASE_URL`.

Le mot de passe n'est lu qu'à la **création** du volume. Si tu changes `POSTGRES_PASSWORD` dans `.env` après coup, il faut repartir de zéro.

### 4. Lancer l'API

```bash
npm run dev
```

L'API écoute sur `http://localhost:3000` et redémarre à chaque modification d'un fichier. Pour vérifier qu'elle répond (tant qu'aucune route n'est déclarée, la réponse est un 404 au format d'erreur du framework) :

```bash
curl -i http://localhost:3000/
# HTTP/1.1 404 Not Found
# {"error":{"code":"NOT_FOUND","message":"No route for GET /","details":null}}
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
  security/     JWT, hachage
  files/        upload et service de fichiers
apps/api
  database/schema.sql
  src/          config, kernel, routes, contrôleurs
```

## Utilisation du framework

### Configuration

`loadConfig(process.env)` est le seul endroit qui lit l'environnement. Le kernel valide la configuration au démarrage et refuse de démarrer en nommant chaque valeur fautive (`JWT_SECRET is required...`). Aucun secret n'a de valeur par défaut.

### Kernel

```ts
// apps/api/src/kernel.ts
export const kernel = new Kernel(config, { middlewares: [/* globaux */], database })
await kernel.start()   // valide la config, compile les routes, ouvre la base, écoute
await kernel.stop()    // arrêt gracieux (aussi sur SIGINT / SIGTERM)
```

### Routes

```ts
Route.get('/journeys', list).name('journeys.index')
Route.get('/journeys', listV2, { version: 'v2' }).name('journeys.v2.index')

Route.group({ prefix: '/journeys/{journeyId}', middlewares: [auth], name: 'steps.' }, () => {
  Route.post('/steps', addStep).name('store')            // nom final : steps.store
})

Route.url('steps.store', { journeyId: 3 })               // "/v1/journeys/3/steps"
```

Motifs acceptés : littéraux, `{id}` (un segment non vide), `{nom}.json`, `{path*}` (fin de chemin entière, en dernier). Une route statique gagne toujours sur une route dynamique. 404 si aucun chemin ne correspond, 405 avec l'en-tête `Allow` si seule la méthode diffère.

Versions : une route sans version prend la version par défaut (`API_DEFAULT_VERSION`). `/journeys` et `/v1/journeys` mènent à la même route ; la version résolue est dans `ctx.version`.

### Contrôleurs et réponses

```ts
const show: Handler = ({ params, query }) => json({ id: params.id, page: query.get('page') })
```

Formats fournis : `json` (par défaut), `text`, `html`, `xml`. Un autre format s'ajoute sans toucher au framework : `registerSerializer('csv', { contentType: 'text/csv', serialize })`. Un `Buffer` ou un flux `Readable` est envoyé tel quel (streaming).

### Middlewares

```ts
const timer: Middleware = async (ctx, next) => {
  const response = await next()        // le reste de la chaîne s'exécute ici
  return { ...response, headers: { ...response.headers, 'x-time': '...' } }
}
```

Ordre : globaux → groupes (du plus externe au plus interne) → route. Un middleware peut répondre sans appeler `next()`. Toute erreur (même après `next()`, même asynchrone) est transformée en réponse au format unique :

```json
{ "error": { "code": "NOT_FOUND", "message": "...", "details": null } }
```

En production, une erreur interne renvoie un message générique.

## Base de données

Schéma : [apps/api/database/schema.sql](apps/api/database/schema.sql) (users, journeys, steps, comments, tags). Suppression logique via `deleted_at`.

## Déploiement

_À compléter._
