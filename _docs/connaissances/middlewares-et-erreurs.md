# Middlewares, contrôleurs et erreurs HTTP

| Auteur | Date | Catégorie |
| --- | --- | --- |
| Adrien | 2026-12-13 | Framework |

**En bref** : un middleware s'occupe de ce qui est commun à beaucoup de routes (refuser, préparer, journaliser, compresser, mettre les erreurs en forme) ; le contrôleur, au centre, fait le travail propre à une route. Ils ne s'appellent pas directement : ils communiquent par le contexte `ctx` à l'aller et par la réponse au retour (modèle en oignon). Toute erreur sort au même format JSON, quel que soit l'endroit où elle a été levée.

## Explication

### Contrôleur et middleware

Les deux types, dans [`types.ts`](../../packages/framework/src/core/types.ts) :

```ts
type Handler    = (ctx: Context) => HttpResponse              // contrôleur
type Middleware = (ctx: Context, next: Next) => HttpResponse  // middleware
```

Toute la différence est `next` : le middleware décide s'il appelle la suite ; le contrôleur n'a pas de suite, il est au bout de la chaîne.

### Le modèle en oignon

Ils communiquent par deux canaux :

1. **À l'aller, par `ctx`** : un objet qui traverse toute la chaîne. Chaque middleware peut y déposer quelque chose, le contrôleur le lit.
2. **Au retour, par la réponse** : le contrôleur renvoie une réponse, qui remonte à travers les middlewares ; chacun peut la modifier.

Exemple avec `GET /me` :

```
requête ─► logger ─► compression ─► errorHandler ─► rateLimit ─► bodyParser ─► authenticate ─► showProfile
                                                     (429 ?)                    (401 ?)          │
                                                                                range l'utilisateur
                                                                                dans ctx.state   │
réponse ◄─ note la durée ◄─ compresse ◄─ ................................................ ◄─ json(profil)
```

`authenticate` vérifie le jeton et range l'utilisateur dans `ctx.state`. `showProfile` le relit avec `currentUser(ctx)` : il ne vérifie pas le jeton lui-même, il fait confiance au middleware passé avant lui. Au retour, `compression` compresse et `logger` note le statut et la durée (c'est pour ça qu'il écrit `await next()` et continue après).

Ordre d'exécution : middlewares **globaux** ([`apps/api/src/kernel.ts`](../../apps/api/src/kernel.ts)), puis ceux du **groupe**, puis ceux de la **route**, puis le contrôleur.

### Les trois sortes de middlewares

#### 1. Les filtres : laisser passer ou bloquer

| Middleware | Erreur | Signification dans le projet |
| --- | --- | --- |
| `authenticate` | **401** | **Authentification** manquante : on ne sait pas qui tu es (jeton absent, invalide ou expiré) |
| `requireRole` | **403** | Tu es identifié, mais tu n'as **pas le droit** (un « user » sur `/admin/users`) |
| `cors` | **403** | La requête vient d'un site non autorisé (et répond lui-même 204 au preflight `OPTIONS`, sans appeler le contrôleur) |
| `rateLimit` | **429** | Trop de requêtes dans un temps donné |

**401 ou 403 ?** 401 répond à « qui es-tu ? », 403 à « as-tu le droit ? ».

**La 429 en détail** ([`rate-limit.ts`](../../packages/framework/src/middlewares/rate-limit.ts)) :

- Sur `POST /auth/login` : **3 essais par fenêtre glissante de 10 minutes**, comptés par IP **et** par compte (par IP seule, toute une salle derrière la même IP serait bloquée ; par compte seul, n'importe qui pourrait bloquer le compte d'un autre).
- Fenêtre glissante : à chaque requête, on oublie les essais de plus de 10 minutes et on compte ceux qui restent. Il faut donc attendre que **l'essai le plus ancien** ait 10 minutes : de 1 seconde à 10 minutes. Exemple : essais à 14 h 00, 14 h 03, 14 h 05 ; refus à 14 h 06 avec `Retry-After: 240`, un nouvel essai est possible à 14 h 10.
- Le temps à attendre est dans l'en-tête `Retry-After` (en secondes) et dans `details.retryAfter`.
- L'essai est compté **avant** d'appeler `next()` : une connexion réussie compte aussi. Un essai refusé en 429 ne compte pas.
- Limite globale en plus : 100 requêtes par minute et par IP sur toutes les routes (`RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS`).

#### 2. La préparation : lire la requête et ranger dans `ctx`

L'en-tête **`Content-Type`** indique quel middleware lit le corps.

| Middleware | Ce qu'il lit | Erreurs |
| --- | --- | --- |
| `bodyParser` (global) | Corps JSON, formulaire sans fichier, texte | **400** JSON invalide, **413** au-delà de `BODY_LIMIT=1048576` (1 Mo) |
| `multipart` (3 routes) | Formulaire avec fichier : `PUT /me/avatar`, `POST /journeys`, `POST /journeys/{id}/steps` | **400**, **413**, **415** |
| `authenticate` | Le jeton : range l'utilisateur dans `ctx.state` | (c'est aussi un filtre) |

**Le multipart** (`multipart/form-data`) est le format d'un formulaire qui contient un fichier : le corps est découpé en parties séparées par une `boundary`, chaque partie est un champ texte ou un fichier (octets bruts). L'upload est l'action, le multipart est le format. `bodyParser` laisse passer le multipart, qui a son propre lecteur ([`upload.ts`](../../packages/framework/src/files/upload.ts)).

**413, corps trop gros** :

- `bodyParser` : 1 Mo au maximum (`PAYLOAD_TOO_LARGE`) ;
- `multipart` : chaque fichier `UPLOAD_MAX_SIZE=5242880`, soit 5 Mo (`FILE_TOO_LARGE`), chaque champ texte 16 Ko (`FIELD_TOO_LARGE`), le corps entier environ 5,4 Mo (`PAYLOAD_TOO_LARGE`).

Pourquoi : empêcher un envoi énorme de remplir la mémoire du serveur. Refus **avant** de lire si `Content-Length` annonce trop, sinon **pendant** la lecture dès que la limite est franchie (le client peut mentir sur la taille). La réponse porte `Connection: close`. Les limites viennent de `.env`, lues par le module de configuration : `body-parser.ts` ne fait que les recevoir.

**415, type de fichier refusé** : le serveur lit les **premiers octets** du fichier (« nombres magiques » : `FF D8 FF` pour un JPEG, `89 50 4E 47` pour un PNG…), **jamais l'extension** ni le type annoncé par le navigateur, qui peuvent mentir. Types autorisés : `UPLOAD_ALLOWED_TYPES`, par défaut JPEG, PNG et WebP (le GIF est reconnu mais pas autorisé). `virus.php` renommé `virus.jpg` : 415. Un vrai PNG nommé `photo.txt` : accepté, et enregistré sous `<uuid>.png`.

#### 3. Les enveloppes : laisser passer, puis agir au retour

| Middleware | Au retour |
| --- | --- |
| `logger` | Une ligne de journal : statut, durée, IP, URL, nom de la route |
| `compression` | Compresse la réponse si le client l'accepte (`Accept-Encoding`) |
| `securityHeaders` | Ajoute les en-têtes de sécurité |
| `errorHandler` | Rattrape toute erreur levée plus loin et la transforme en réponse JSON |

### Le parcours d'une erreur

Il faut distinguer **qui détecte** l'erreur (et la lève avec `throw new HttpError(...)`) et **qui la met en forme** : `errorHandler` ([`error-handler.ts`](../../packages/framework/src/middlewares/error-handler.ts)), un `try/catch` autour de `next()`. Toutes les erreurs sortent au même format ([`errors.ts`](../../packages/framework/src/core/errors.ts)) :

```json
{ "error": { "code": "NOT_FOUND", "message": "Journey not found", "details": null } }
```

Une erreur qui n'est pas une `HttpError` (un bug, une base injoignable) devient une **500 `INTERNAL_ERROR`**, avec un message générique en production ; le vrai détail part dans les journaux (stderr).

**La 404 d'une route inconnue n'est pas levée par un middleware** : c'est le kernel qui voit qu'aucune route ne correspond ([`kernel.ts`](../../packages/framework/src/core/kernel.ts)). Il remplace le contrôleur absent par un faux contrôleur qui lève la 404, et ce faux contrôleur passe quand même par les middlewares globaux : une 404 est journalisée et reçoit les en-têtes CORS et de sécurité.

### Les erreurs qui ne viennent pas d'un middleware

| Erreur | Qui la lève | Quand |
| --- | --- | --- |
| **400** `BAD_REQUEST` | kernel | URL mal encodée (`%zz`) |
| **404** | kernel | Aucune route ne correspond |
| **405** | kernel | La route existe, mais pas avec cette méthode (en-tête `Allow`) |
| **404** | contrôleurs | Ressource inexistante ; aussi un carnet privé d'une autre personne, ou un carnet qui n'est pas le tien quand tu veux le modifier : 404 plutôt que 403 pour ne pas révéler qu'il existe |
| **401** `INVALID_CREDENTIALS` | contrôleur `login` | Mauvais courriel **ou** mauvais mot de passe, même réponse dans les deux cas |
| **409** `REGISTRATION_FAILED` | contrôleur `register` | Courriel déjà pris, message volontairement vague |
| **422** `VALIDATION_ERROR` | validateur, dans les contrôleurs | Champ manquant ou invalide, détaillé champ par champ dans `details` |

`ConfigError` n'est pas une réponse HTTP : elle se produit au démarrage, quand une variable de `.env` manque ou est fausse, et l'API refuse de démarrer en nommant la valeur fautive.

## Dans notre projet

- Les types : [`core/types.ts`](../../packages/framework/src/core/types.ts). Le pipeline : [`core/kernel.ts`](../../packages/framework/src/core/kernel.ts).
- Les middlewares : [`middlewares/`](../../packages/framework/src/middlewares/), [`security/auth.ts`](../../packages/framework/src/security/auth.ts), [`files/upload.ts`](../../packages/framework/src/files/upload.ts).
- Les middlewares globaux de l'API : [`apps/api/src/kernel.ts`](../../apps/api/src/kernel.ts) ; ceux des routes : [`apps/api/src/routes/`](../../apps/api/src/routes/).
- Sujet : [§ 2.5](../sujet.md) (middlewares), [§ 2.9](../sujet.md) (sécurité, 404 plutôt que 403).

## Questions possibles en soutenance

**Quelle est la différence entre un middleware et un contrôleur ?**
Le middleware reçoit `ctx` et `next` : il traite ce qui est commun à beaucoup de routes et décide s'il passe la main. Le contrôleur reçoit seulement `ctx` : il est au bout de la chaîne et fait le travail propre à la route.

**Comment le contrôleur `showProfile` sait-il qui est connecté ?**
`authenticate`, placé avant lui, a vérifié le jeton et rangé l'utilisateur dans `ctx.state`. Le contrôleur le relit avec `currentUser(ctx)`.

**Pourquoi le logger écrit-il `await next()` puis continue ?**
Pour agir au retour : il ne connaît le statut et la durée qu'une fois la réponse revenue du contrôleur. C'est le modèle en oignon.

**Qui produit la 404 d'une route inconnue ?**
Le kernel, pas un middleware. Mais il la fait passer par les middlewares globaux pour qu'elle soit journalisée et au format de l'API.

**Pourquoi refuser un fichier d'après ses premiers octets plutôt que son extension ?**
L'extension et le `Content-Type` sont choisis par le client et peuvent mentir. Les premiers octets sont le vrai contenu.

**Après 3 essais de connexion, combien de temps attendre ?**
Jusqu'à ce que le plus ancien des 3 essais ait 10 minutes (fenêtre glissante) : entre 1 seconde et 10 minutes. La durée exacte est dans `Retry-After`.

## Pour aller plus loin

- [MDN : codes de réponse HTTP](https://developer.mozilla.org/fr/docs/Web/HTTP/Status) : la signification de chaque statut.
- [MDN : `Retry-After`](https://developer.mozilla.org/fr/docs/Web/HTTP/Headers/Retry-After) : l'en-tête renvoyé avec la 429.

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
