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
