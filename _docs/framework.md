# Utilisation du framework

Comment écrire une application avec le framework (`packages/framework`). L'installation du projet est décrite dans le [README](../README.md).

## Configuration

`loadConfig(process.env)` est le seul endroit qui lit l'environnement. Le kernel valide la configuration au démarrage et refuse de démarrer en nommant chaque valeur fautive (`JWT_SECRET is required...`). Aucun secret n'a de valeur par défaut.

## Kernel

```ts
// apps/api/src/kernel.ts
export const kernel = new Kernel(config, { middlewares: [/* globaux */], database })
await kernel.start()   // valide la config, compile les routes, ouvre la base, écoute
await kernel.stop()    // arrêt gracieux (aussi sur SIGINT / SIGTERM)
```

## Routes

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

## Contrôleurs et réponses

```ts
const show: Handler = ({ params, query }) => json({ id: params.id, page: query.get('page') })
```

Formats fournis : `json` (par défaut), `text`, `html`, `xml`. Un autre format s'ajoute sans toucher au framework : `registerSerializer('csv', { contentType: 'text/csv', serialize })`. Un `Buffer` ou un flux `Readable` est envoyé tel quel (streaming).

## Middlewares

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

### Middlewares fournis

Tous se règlent depuis la configuration. Ordre recommandé (celui de `apps/api/src/kernel.ts`) :

```ts
const requestMetrics = metrics()
new Kernel(config, {
  middlewares: [
    requestMetrics,                           // compteurs et temps de réponse, lus par requestMetrics.snapshot()
    logger(config.logging),                   // une ligne JSON par requête : durée, IP, URL, user-agent, statut, route
    securityHeaders(config.securityHeaders),  // sur toutes les réponses, erreurs comprises
    cors(config.cors),                        // origine refusée → 403 ; preflight → 204
    compression(config.compression),          // br / gzip / deflate selon Accept-Encoding, au-dessus du seuil, Vary
    errorHandler(),                           // erreurs → format unique ; erreurs internes écrites sur stderr
    rateLimit(config.rateLimit),              // fenêtre glissante par IP → 429 + Retry-After
    bodyParser({ limit: config.bodyLimit }),  // ctx.body : unknown (JSON, formulaire, texte, Buffer) ; 413 au-delà
  ],
})
```

| Middleware | Points à connaître |
| --- | --- |
| `rateLimit({ max, windowMs, key? })` | Fenêtre glissante : on garde l'instant de chaque requête. Pas de minuterie globale : au plus une minuterie par client, calée sur sa plus ancienne requête ; quand la fenêtre est vide, le client est oublié. `close()`, appelé par le kernel à l'arrêt, annule toutes les minuteries. `windowMs` ne dépasse pas 2³¹−1 ms (limite de `setTimeout`). |
| `logger({ enabled?, write? })` | N'écrit ni le corps de la requête (mots de passe), ni la chaîne de requête (jetons) : seulement le chemin. |
| `compression({ threshold })` | Ne compresse ni les flux (fichiers), ni les réponses vides ou sous le seuil, ni les types déjà compressés (images...), ni une réponse `Cache-Control: no-transform`. Retire `Content-Length` et rend l'`ETag` faible. |
| `bodyParser({ limit })` | Ne lit pas le `multipart/form-data` (laissé au téléversement). JSON invalide → 400 `INVALID_JSON`. |
| `cors({ enabled, origins, ... })` | Une requête sans `Origin`, ou dont l'origine est l'hôte de l'API, passe. `Vary: Origin` est ajouté à toutes les réponses. |
| `errorHandler({ report? })` | Le kernel fait la même conversion en dernier recours. |

`securityHeaders`, `cors` et `compression` s'appliquent aussi aux réponses d'erreur, quel que soit leur ordre : ils utilisent `settle(ctx, next)`, qui transforme une erreur levée plus loin en réponse. Une erreur interne n'est jamais perdue : `settle`, `errorHandler` et le kernel la rapportent sur la sortie d'erreur (`reportError`).

Un middleware qui garde des ressources expose `close()` (type `ClosableMiddleware`) : le kernel l'appelle une fois à l'arrêt, qu'il soit global, de groupe ou de route.

Les booléens de la configuration (`CORS_ENABLED`, `LOG_ENABLED`, `TRUST_PROXY`) n'acceptent que `true` ou `false` : `TRUST_PROXY=1` est refusé au démarrage au lieu de valoir `false` en silence.

Derrière un reverse proxy, `TRUST_PROXY=true` fait lire l'IP du client dans la dernière entrée de `X-Forwarded-For` (celle ajoutée par notre proxy) : sans cela, toutes les requêtes auraient l'IP du proxy, et la limitation de débit les compterait ensemble.

## Authentification

Un jeton signé (JWT) contient l'identifiant de l'utilisateur et son rôle. Le client le reçoit à la connexion et le renvoie à chaque requête dans l'en-tête `Authorization: Bearer <jeton>`. Le jeton n'est lu nulle part ailleurs : ni cookie, ni paramètre d'URL (une URL finit dans les journaux).

```ts
import { authenticate, currentUser, findCurrentUser, requireRole } from 'framework'

// Route réservée aux personnes connectées
Route.get('/me', (ctx) => json(currentUser(ctx)))   // { id: 42, role: 'user' }
  .middleware(authenticate(config.jwt))
  .name('me.show')

// Groupe réservé à un rôle : requireRole se place après authenticate
Route.group({ prefix: '/admin', middlewares: [authenticate(config.jwt), requireRole('admin')], name: 'admin.' }, () => {
  // ...
})

// Authentification facultative : anonyme sans jeton, 401 si le jeton est invalide
Route.get('/journeys', (ctx) => {
  const user = findCurrentUser(ctx)   // AuthUser | undefined
  // ...
}).middleware(authenticate(config.jwt, { optional: true }))
```

| Fonction | Rôle |
| --- | --- |
| `authenticate(config.jwt, { optional? })` | Vérifie le jeton et range l'utilisateur dans `ctx.state.user`. 401 sans jeton (sauf `optional`), ou avec un jeton expiré ou invalide. |
| `requireRole('admin', ...)` | 403 si le rôle de l'utilisateur n'est pas dans la liste ; 401 s'il n'y a pas d'utilisateur. Le framework ne connaît aucun rôle : l'application les nomme. |
| `currentUser(ctx)` | L'utilisateur authentifié, typé `{ id: number, role: string }`, ou une 401. À utiliser dans les contrôleurs, au lieu de lire `ctx.state`. |
| `findCurrentUser(ctx)` | Pareil, mais `undefined` pour une requête anonyme. |
| `signToken({ id, role }, config.jwt)` | Crée le jeton, valable `JWT_EXPIRES_IN` secondes. Utilisé à la connexion. |
| `verifyToken(jeton, config.jwt)` | Ce qu'utilise `authenticate` : signature, algorithme, expiration, puis contenu. |
| `hashPassword(motDePasse, config.bcryptCost)` | Hachage bcrypt, avec un sel aléatoire inclus dans le résultat. Refuse un coût hors de 4 à 31, au lieu de le corriger en silence. |
| `verifyPassword(motDePasse, hash)` | `true` si le mot de passe correspond. Le coût et le sel sont lus dans le hachage. |

Réponses d'erreur, au format unique :

| Cas | Statut | Code | En-tête |
| --- | --- | --- | --- |
| Pas d'en-tête `Authorization` | 401 | `UNAUTHENTICATED` | `WWW-Authenticate: Bearer` |
| Jeton expiré | 401 | `TOKEN_EXPIRED` | `WWW-Authenticate: Bearer error="invalid_token"` |
| Autre schéma que `Bearer`, jeton mal formé, mauvaise signature, autre algorithme, contenu inattendu | 401 | `TOKEN_INVALID` | `WWW-Authenticate: Bearer error="invalid_token"` |
| Jeton valide, rôle insuffisant | 403 | `FORBIDDEN` | |

À savoir :

- **L'algorithme est imposé (HS256)**, à la signature comme à la vérification. Un jeton qui annonce `alg: none` (sans signature) ou un autre algorithme est refusé, même signé avec le bon secret.
- **Le contenu est revérifié** avec le validateur après la signature : `sub` doit être un entier positif écrit en chaîne, `role` une chaîne non vide.
- **Le rôle vient du jeton** : un changement de rôle en base ne s'applique qu'au prochain jeton, donc au plus tard après `JWT_EXPIRES_IN` secondes. La déconnexion consiste à oublier le jeton côté client ; aucune liste de révocation n'est exigée (§ 3.1).
- **bcrypt ne lit que les 72 premiers octets** d'un mot de passe : deux mots de passe qui ne diffèrent qu'après sont acceptés l'un pour l'autre. La validation de l'inscription doit donc borner la longueur.
- **Les tests utilisent un coût de 4** pour rester rapides ; l'application lit `BCRYPT_COST` (12 par défaut).

## Fichiers

Trois réglages, dans `.env` : `UPLOAD_DIR` (répertoire de stockage), `UPLOAD_MAX_SIZE` (taille maximale d'un fichier, en octets) et `UPLOAD_ALLOWED_TYPES` (types autorisés).

```ts
import { multipart, saveUpload, serveUpload, uploadedFile, v } from 'framework'

// Téléverser : multipart lit le formulaire, le contrôleur valide puis enregistre
const profileForm = v.object({ displayName: v.string().trim().min(1).max(100) })

Route.post('/me/avatar', async (ctx) => {
  const { displayName } = profileForm.parse(ctx.body)   // les champs texte, comme du JSON
  const avatar = uploadedFile(ctx, 'avatar')            // UploadedFile | undefined
  if (avatar === undefined) throw new HttpError(422, 'AVATAR_REQUIRED', 'An avatar is required')
  const name = await saveUpload(avatar, config.upload)  // "3f2a…c9.png", à enregistrer en base
  // ...
}).middleware(authenticate(config.jwt), multipart(config.upload))

// Servir : une route à fin de chemin
Route.get('/uploads/{path*}', serveUpload(config.upload)).name('uploads.show')
Route.url('uploads.show', { path: name })               // URL à renvoyer au client
```

| Fonction | Rôle |
| --- | --- |
| `multipart(config.upload, { maxFiles?, maxFields?, maxFieldSize? })` | Middleware. Lit un corps `multipart/form-data` : les champs texte vont dans `ctx.body`, les fichiers sont vérifiés (taille, type) et gardés en mémoire. Les autres types de corps passent sans changement. **N'écrit rien sur le disque.** Par défaut : 1 fichier, 20 champs, 16 Kio par champ. |
| `uploadedFile(ctx, 'champ')` | Le fichier reçu dans ce champ : `{ field, originalName, type, extension, size, data }`, ou `undefined`. `uploadedFiles(ctx)` les renvoie tous. |
| `saveUpload(fichier, config.upload)` | Écrit le fichier sous un **nom généré** (UUID + extension du type reconnu) et renvoie ce nom. Crée le répertoire au besoin, n'écrase jamais un fichier. |
| `deleteUpload(nom, config.upload)` | Supprime un fichier enregistré (l'ancien avatar, par exemple). Sans erreur s'il n'existe plus ; refuse un nom qui sortirait du répertoire. |
| `serveUpload(config.upload)` | Contrôleur. Envoie le fichier **en flux**, avec `Content-Type` et `Content-Length`. |

Réponses d'erreur, au format unique :

| Cas | Statut | Code |
| --- | --- | --- |
| Corps mal formé (frontière absente, partie tronquée, en-têtes cassés, champ en double) | 400 | `INVALID_MULTIPART` |
| Plus de fichiers ou de champs qu'autorisé | 400 | `TOO_MANY_FILES`, `TOO_MANY_FIELDS` |
| Fichier plus gros que `UPLOAD_MAX_SIZE` | 413 | `FILE_TOO_LARGE` |
| Champ texte trop long, ou corps entier trop gros | 413 | `FIELD_TOO_LARGE`, `PAYLOAD_TOO_LARGE` |
| Type non autorisé ou non reconnu | 415 | `UNSUPPORTED_MEDIA_TYPE` |
| Fichier servi absent, ou chemin forgé | 404 | `NOT_FOUND` |

À savoir :

- **Le type est reconnu par le contenu**, par les premiers octets du fichier (sa « signature ») : JPEG, PNG, GIF et WebP. Le type et le nom annoncés par le client sont ignorés : un script renommé en `photo.png` est refusé. Un type que le framework ne sait pas reconnaître est refusé, même s'il figure dans `UPLOAD_ALLOWED_TYPES`.
- **Le nom du client n'est jamais un chemin** : il reste disponible dans `originalName`, à titre d'information, mais le fichier est enregistré sous un UUID.
- **Rien n'est écrit avant `saveUpload`** : une requête refusée ensuite (422, 403...) ne laisse aucun fichier orphelin. À l'inverse, si l'enregistrement en base échoue après `saveUpload`, c'est au contrôleur d'appeler `deleteUpload`.
- **Le corps est lu en entier en mémoire**, puis découpé ; sa taille est bornée (fichiers + champs + une marge), et une taille annoncée trop grande est refusée avant toute lecture. Le commentaire de `bodyParser` (« le téléversement le lit lui-même, en flux ») date d'avant ce choix : `bodyParser` laisse bien passer le multipart, mais `multipart` ne le lit pas morceau par morceau.
- **Le service de fichiers ne sort jamais du répertoire** : il refuse, avec une 404, un chemin absolu, un octet nul, une barre oblique inverse, et tout segment vide, `.`, `..` ou caché (`.env`). Puis il vérifie sur le disque, liens symboliques résolus, que le fichier est bien dans le répertoire. Il répond 404 et non 403, pour ne rien révéler.
- **Qui peut voir un fichier** : c'est la route qui décide (`authenticate` ou non). Sans middleware, les fichiers sont publics, mais leur nom est impossible à deviner. Voir le point 12 des [questions ouvertes](questions-ouvertes.md) pour les couvertures des carnets privés.

## Validation

Le corps d'une requête (`ctx.body`) et ses paramètres (`ctx.query`) arrivent de l'extérieur : leur type est `unknown`. Le validateur vérifie qu'ils correspondent à un schéma et renvoie une valeur **typée et nettoyée** : le type de sortie du schéma est le type d'entrée du contrôleur, sans aucune conversion.

```ts
import { type Handler, type Infer, v } from 'framework'

const createJourney = v.object({
  title: v.string().trim().min(3).max(200),
  summary: v.string().max(2000).default(''),
  visibility: v.enum(['private', 'public']).default('private'),
  tags: v.array(v.string().min(2)).max(10).optional(),
})

type CreateJourney = Infer<typeof createJourney>
// { title: string; summary: string; visibility: 'private' | 'public'; tags?: string[] | undefined }

const store: Handler = ({ body }) => {
  const input = createJourney.parse(body)   // input : CreateJourney, ou erreur 422
  // ...
}
```

| Schéma | Règles |
| --- | --- |
| `v.string()` | `.min(n)`, `.max(n)` (longueur), `.regex(motif, message?)`, `.email()`, `.trim()` |
| `v.number()` | `.int()`, `.min(n)`, `.max(n)` (bornes incluses), `.positive()`, `.negative()`, `.nonNegative()`, `.coerce()` ; refuse `NaN` et `Infinity` |
| `v.boolean()` | |
| `v.date()` | un objet `Date` valide (ce que PostgreSQL renvoie pour `TIMESTAMPTZ` et `DATE`) ; `.coerce()` accepte aussi une date ISO en chaîne (`"2026-12-07"`) |
| `v.enum([...])` | une valeur parmi une liste ; le type est l'union des valeurs |
| `v.array(schéma)` | `.min(n)`, `.max(n)` (nombre d'éléments) ; chaque élément est validé par le schéma |
| `v.object({...})` | un schéma par clé, imbrications comprises |
| tous | `.optional()` (valeur absente acceptée), `.nullable()` (`null` accepté), `.default(valeur)` (remplace une valeur absente) |

Points à connaître :

- **Clés non déclarées retirées** : `v.object()` ne recopie que les clés de son schéma. Un champ glissé par le client (`role`, `id`, `authorId`...) disparaît sans erreur. Les propriétés héritées du prototype et un `__proto__` envoyé en JSON sont ignorés.
- **Toutes les erreurs d'un coup** : la validation ne s'arrête pas à la première erreur. `parse()` lève une `ValidationError` (une `HttpError` 422) que le kernel ou `errorHandler` transforme en réponse au format unique :

  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Request validation failed",
      "details": [
        { "path": "title", "code": "TOO_SHORT", "message": "Must be at least 3 characters" },
        { "path": "steps.1.position", "code": "NEGATIVE", "message": "Must be 0 or greater" }
      ]
    }
  }
  ```

  Codes : `REQUIRED` (valeur absente), `INVALID_TYPE` (mauvais type, `null` compris), `TOO_SHORT`, `TOO_LONG`, `PATTERN_MISMATCH`, `INVALID_EMAIL`, `NOT_INTEGER`, `TOO_SMALL`, `TOO_BIG`, `NOT_POSITIVE`, `NOT_NEGATIVE`, `NEGATIVE`, `NOT_ALLOWED`, `TOO_FEW_ITEMS`, `TOO_MANY_ITEMS`.
- **Paramètres d'URL et formulaires** : ils n'envoient que des chaînes. `.coerce()` fait accepter un nombre écrit en chaîne (`"2"` → `2`) ; sans lui, une chaîne est refusée là où un nombre est attendu, ce qui est le comportement voulu pour du JSON.

  ```ts
  const listQuery = v.object({
    page: v.number().int().min(1).coerce().default(1),
    limit: v.number().int().min(1).coerce().default(20),
  })
  const { page, limit } = listQuery.parse(Object.fromEntries(query))
  ```
- **Clé facultative absente** : elle reste absente de l'objet renvoyé, au lieu de valoir `undefined`. Une clé avec `.default()` a toujours une valeur. Une clé `.nullable()` doit être présente, mais peut valoir `null` : c'est le cas des colonnes SQL sans valeur (`cover_path`, `deleted_at`).
- **Ordre des étapes** : les règles d'une chaîne s'appliquent dans l'ordre d'écriture. `v.string().trim().min(3)` retire les espaces avant de mesurer la longueur.
- **Schémas immuables** : chaque méthode renvoie un nouveau schéma. Un schéma de base peut être réutilisé sans risque.
- **`check(valeur, chemin)`** fait la même vérification que `parse()` sans lever d'erreur : il renvoie `{ ok: true, value }` ou `{ ok: false, issues }`.

## Base de données

Le Query Builder construit des requêtes PostgreSQL morceau par morceau, puis les exécute avec le module `pg`. Il ne connaît ni la requête HTTP, ni le contrôleur, ni le format de la réponse. Ce n'est pas un ORM : il assemble des requêtes, il ne fait pas correspondre les tables à des objets.

### Mise en place

```ts
// apps/api/src/database.ts
export const db = PostgresDatabase.fromUrl(config.databaseUrl)

// apps/api/src/kernel.ts
export const kernel = new Kernel(config, { database: db, middlewares: [...] })
```

Le kernel appelle `db.connect()` au démarrage (un `SELECT 1`) et `db.close()` à l'arrêt. **Conséquence : l'API ne démarre plus sans base.** En développement, la base Docker doit tourner avant `npm run dev` (README, section 3), sinon le démarrage échoue avec `connect ECONNREFUSED 127.0.0.1:5432`. Les tests (`npm test`) et la CI, eux, n'ont pas besoin de base : ils utilisent un faux pool.

### Lire

```ts
const journeyRow = v.object({
  id: v.number().int(),
  title: v.string(),
  cover_path: v.string().nullable(),
  created_at: v.date(),
  stepsCount: v.number().int(),
})

const base = db
  .table('journeys')
  .select('journeys.id', 'journeys.title', 'journeys.cover_path', 'journeys.created_at')
  .aggregate('countDistinct', 'steps.id', 'stepsCount')
  .leftJoin('steps', 'steps.journey_id', '=', 'journeys.id')
  .where('journeys.visibility', '=', 'public')
  .whereNull('journeys.deleted_at')
  .whereSearch(['journeys.title', 'journeys.summary'], search)
  .groupBy('journeys.id')

const total = await base.count()                                              // sans tri ni pagination
const rows = await base.orderBy('stepsCount', 'desc').limit(20).offset(40).get(journeyRow)
const one = await db.table('users').where('email', '=', email).first(userRow) // une ligne ou undefined
```

| Méthode | SQL |
| --- | --- |
| `select('col', 'table.col', 'table.*', { alias: 'col' })` | colonnes (toutes par défaut), qui s'ajoutent d'un appel à l'autre |
| `where(col, op, valeur)` | `=`, `<>`, `<`, `<=`, `>`, `>=`, `like`, `ilike` ; toujours combinées par `AND` |
| `whereIn(col, [...])`, `whereNull(col)`, `whereNotNull(col)` | `IN (...)` (liste vide : aucune ligne), `IS NULL`, `IS NOT NULL` |
| `whereSearch([cols], terme, langue?)` | recherche plein texte, même expression que l'index `journeys_search_idx` (`french` par défaut, ou `english`, `simple`) |
| `join(table, a, op, b)`, `leftJoin(table, a, op, b, { whereNull? })` | `INNER JOIN`, `LEFT JOIN` entre deux colonnes ; `whereNull` ajoute `AND colonne IS NULL` à la jointure (compter les commentaires non supprimés sans perdre les carnets qui n'en ont pas) |
| `aggregate(fn, col, alias)` | `count` (avec `*`), `countDistinct`, `sum`, `avg`, `min`, `max` |
| `groupBy(...cols)`, `having(fn, col, op, valeur)` | `GROUP BY`, `HAVING` |
| `orderBy(col, 'asc' \| 'desc')`, `limit(n)`, `offset(n)` | tri (un alias d'agrégation est accepté) et pagination |
| `get(schéma?)`, `first(schéma?)`, `count()` | exécution : toutes les lignes, la première (`LIMIT 1`), le total |
| `toSQL()` | `{ text, values }` sans rien exécuter, pour les tests et le débogage |

**Résultats vérifiés** : sans schéma, `get()` renvoie `unknown[]`. Avec un schéma du validateur, chaque ligne est vérifiée, typée et nettoyée des colonnes non déclarées (un `password_hash` ne sort jamais par accident). Une ligne qui ne correspond pas au schéma lève une `ResultError` : c'est un bug du serveur, donc une 500, pas une 422.

**Types renvoyés par PostgreSQL** : les colonnes `TIMESTAMPTZ` et `DATE` arrivent en objets `Date` (`v.date()`), une colonne sans valeur en `null` (`.nullable()`). `COUNT` et `SUM` sont convertis par le Query Builder (`::integer`, `::double precision`) : sans cela, `pg` les transmettrait en chaînes.

**Plusieurs jointures** : chaque jointure multiplie les lignes (3 étapes × 4 commentaires = 12 lignes). Pour compter, utiliser `countDistinct`.

### Écrire

```ts
const created = await db.table('users').insert(input).returning('id', 'created_at').first(createdRow)
await db.table('steps').insert([{ ... }, { ... }]).run()                        // plusieurs lignes, un seul INSERT
await db.table('journeys').where('id', '=', id).update({ title, updated_at: new Date() }).run()
await db.table('comments').where('id', '=', id).update({ deleted_at: new Date() }).run()   // suppression logique
const removed = await db.table('steps').where('id', '=', id).delete().run()     // nombre de lignes supprimées
```

- `undefined` est ignoré (la colonne n'est pas touchée), `null` vide la colonne : la sortie du validateur se passe telle quelle.
- `returning(...)` renvoie les lignes écrites dans la même requête (identifiant créé, valeurs par défaut) ; `run()` renvoie le nombre de lignes touchées.
- **Refusé** (`QueryBuilderError`) : `update()` ou `delete()` sans `where()` (toute la table serait touchée) ; `insert()` après un `where()` ; `select`, `join`, `orderBy`, `limit`... avant une écriture, qui les ignorerait sans prévenir ; des lignes d'un même `insert` qui n'ont pas les mêmes colonnes.
- `updated_at` n'est pas mis à jour automatiquement : le passer explicitement.

### Transactions

```ts
await db.transaction(async (trx) => {
  const journey = await trx.table('journeys').insert({ ... }).returning('id').first(idRow)
  if (journey === undefined) throw new Error('INSERT returned no row')   // first() peut renvoyer undefined
  await trx.table('steps').insert(steps.map((step) => ({ ...step, journey_id: journey.id }))).run()
})
```

`COMMIT` si la fonction réussit, `ROLLBACK` et erreur relancée sinon ; la connexion est toujours rendue au pool (détruite si même le `ROLLBACK` échoue). **Dans une transaction, utiliser `trx.table()`** : `db.table()` passerait par une autre connexion, hors de la transaction. Un `ROLLBACK` ne remet pas les compteurs d'identifiants (`SERIAL`) à zéro.

### Sécurité

- **Valeurs** : toujours en paramètres liés (`$1`, `$2`...), y compris `limit`, `offset` et le terme de recherche. Aucune valeur n'entre dans le texte SQL.
- **Noms** (tables, colonnes, alias) : un nom ne peut pas être un paramètre lié. Il doit respecter un format strict (lettres, chiffres, `_`, au plus un point `table.colonne`), sinon `QueryBuilderError`, puis il est mis entre guillemets. Les opérateurs, les sens de tri, les fonctions d'agrégation et les langues passent par des listes fermées.
- **Choix du client** (tri, colonne de filtre) : le format strict empêche l'injection, mais pas le tri sur une colonne sensible. Filtrer d'abord avec une liste blanche du validateur :

  ```ts
  const listQuery = v.object({
    sort: v.enum(['created_at', 'stepsCount', 'commentsCount']).default('created_at'),
    direction: v.enum(['asc', 'desc']).default('desc'),
    page: v.number().int().min(1).coerce().default(1),
    limit: v.number().int().min(1).max(50).coerce().default(20),
  })
  ```
- **Pas de SQL brut** : aucune méthode n'accepte un morceau de SQL écrit par l'appelant. Ce qui en demanderait (recherche plein texte, compteurs) a sa méthode dédiée.

### Limites actuelles

Pas de `OR` entre conditions, pas de sous-requête, pas d'alias de table dans les jointures (une même table ne peut pas être jointe deux fois). Aucune fonctionnalité du sujet n'en a besoin ; les ajouter passe par une nouvelle méthode du Query Builder, jamais par du SQL brut.
