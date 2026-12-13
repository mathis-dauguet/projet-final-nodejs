# Le validateur : pourquoi en plus de TypeScript, et comment il marche

| Auteur | Date | Catégorie |
| --- | --- | --- |
| Adrien | 2026-12-07 | Framework |

**En bref** : TypeScript vérifie notre code à la compilation, puis disparaît ; il ne peut rien vérifier de ce qu'un client envoie pendant l'exécution. Le validateur vérifie réellement les données reçues, retire les champs non prévus, et renvoie une valeur dont le type est connu de TypeScript : le contrôleur n'a plus aucune conversion à faire.

## Explication

### Pourquoi TypeScript ne suffit pas

Les types n'existent qu'à la compilation. Une fois le code transformé en JavaScript, il ne reste plus aucune vérification :

```ts
type RegisterBody = { email: string; password: string }

const register: Handler = ({ body }) => {
  const data = body as RegisterBody   // TypeScript te croit sur parole...
  data.email.toLowerCase()            // ... si le client a envoyé { "email": 42 }, plantage
}
```

Le corps d'une requête arrive par le réseau, pendant l'exécution : le client peut envoyer un champ manquant, un nombre à la place d'une chaîne, ou un champ en trop (`"role": "admin"`). C'est pour cela que le sujet exige que les données extérieures soient typées `unknown` et **vérifiées avant usage** (§ 2.6, § 2.11).

### Ce que fait le validateur

```ts
const register = v.object({
  email: v.string().email().max(255),
  password: v.string().min(12),
  displayName: v.string().trim().min(2).max(100),
})

const input = register.parse(body)
// input : { email: string; password: string; displayName: string }
```

1. **Il vérifie à l'exécution** que chaque champ respecte son schéma.
2. **Il nettoie** : les clés non déclarées (`role`, `id`...) ne sont jamais recopiées dans l'objet renvoyé.
3. **Il type** : `parse()` renvoie un objet dont TypeScript connaît le type exact, calculé à partir du schéma (`Infer<typeof register>`).
4. **Il répond 422** si quelque chose ne va pas, avec **toutes** les erreurs et le chemin de chaque champ (`steps.1.position`).

### Comment il est construit

- **`Schema<Output>`** (`schema.ts`) est la classe de base. Chaque type (`StringSchema`, `NumberSchema`, `ObjectSchema`...) écrit une seule méthode, `check(valeur, chemin)`, qui renvoie `{ ok: true, value }` ou `{ ok: false, issues }` **sans lever d'erreur**. C'est ce qui permet à un objet de rassembler les erreurs de tous ses champs avant de répondre.
- **`parse()`** est écrite une fois, dans la classe de base : elle appelle `check()` et lève une **`ValidationError`** s'il y a des erreurs.
- **`ValidationError` hérite de `HttpError`** (statut 422, erreurs dans `details`) : le kernel et `errorHandler` savent déjà la transformer en réponse au format unique. Le validateur n'a rien eu à ajouter au reste du framework.
- **Immuabilité** : `v.string().min(3)` ne modifie pas `v.string()`, il crée un nouveau schéma avec une règle de plus. Un schéma de base se réutilise sans risque.
- **Ordre des étapes** : les règles d'une chaîne s'appliquent dans l'ordre d'écriture. `v.string().trim().min(3)` retire les espaces puis mesure ; `v.string().min(3).trim()` mesure puis retire.
- **`.optional()`, `.nullable()` et `.default()`** enveloppent un autre schéma : le premier laisse passer `undefined`, le deuxième `null`, le troisième remplace `undefined` par une copie de la valeur par défaut.
- **`v.date()`** accepte un objet `Date` valide : c'est ce que PostgreSQL renvoie pour les colonnes de date. Avec `.coerce()`, il accepte aussi une date écrite en chaîne (`"2026-12-07"`), comme celle d'une étape envoyée par le client.
- **`.coerce()`** (nombres) accepte `"2"` pour `2`. Les paramètres d'URL et les formulaires n'envoient que des chaînes ; le JSON, lui, doit envoyer un vrai nombre.

### Le calcul du type d'un objet

`Infer<typeof schema>` retrouve le type `Output` d'un schéma. Pour un objet, `ObjectOutput` le calcule clé par clé :

- une clé dont la valeur peut manquer (`.optional()`) devient facultative (`bio?: string | undefined`) ;
- une clé `.nullable()` reste obligatoire, mais son type accepte `null` (`cover_path: string | null`) ;
- une clé avec `.default()` reste obligatoire : elle a toujours une valeur à la sortie ;
- les autres clés sont obligatoires.

Ce calcul a une limite : TypeScript ne sait pas déduire le type d'un objet construit par une boucle sur ses clés. `ObjectSchema` contient donc **la seule conversion forcée du validateur** (`output as ObjectOutput<S>`), sûre car chaque clé vient d'être validée par son propre schéma, et signalée dans les [questions ouvertes](../questions-ouvertes.md) (point 8). Le développeur qui utilise le framework, lui, n'écrit jamais de `as`.

### Deux protections de sécurité

- Seules les **propriétés propres** de l'objet reçu sont lues (`Object.hasOwn`) : rien n'est lu dans son prototype.
- Un **`__proto__`** envoyé dans le JSON est ignoré : l'objet renvoyé garde un prototype normal. C'est une attaque connue en JavaScript (la « pollution de prototype »).

### Middleware filtre ou validateur : quelle différence ?

Les deux refusent des requêtes, mais ils ne regardent pas la même chose.

- **Le middleware filtre regarde l'enveloppe, sans ouvrir le contenu.** Il ne sait pas ce que la route attend : y a-t-il un jeton valide (`authenticate`) ? Le rôle suffit-il (`requireRole`) ? Trop de requêtes (`rateLimit`) ? Le corps est-il trop gros, le fichier est-il une vraie image (`bodyParser`, `multipart`) ? Ces questions sont **les mêmes pour beaucoup de routes**.
- **Le validateur ouvre l'enveloppe et lit le contenu.** Il sait ce qu'**une route précise** attend : pour `/auth/register`, `email` est-il un courriel, `password` fait-il au moins 8 caractères ? Pour `/journeys?page=…`, `page` est-il un entier supérieur ou égal à 1 ? Ces règles **changent à chaque route** : un middleware global ne pourrait pas les connaître.

Image : à l'aéroport, le **portique de sécurité** (middleware) contrôle tout le monde de la même façon, sans savoir où tu vas ; l'**agent au guichet** (validateur) vérifie que ton formulaire est bien rempli pour ta destination.

Le validateur n'est d'ailleurs pas un middleware : c'est un outil que le contrôleur appelle lui-même (`registerBody.parse(ctx.body)`). Le Query Builder s'en sert aussi, pour vérifier les lignes renvoyées par la base (`.get(schema)`).

Le parcours de `POST /auth/register` :

| Étape | Qui | Ce qui se passe |
| --- | --- | --- |
| 1 | `bodyParser` (middleware) | **Lit** les octets bruts et remplit `ctx.body` avec un objet JavaScript, de type `unknown` : rien n'est vérifié |
| 2 | validateur, appelé par le contrôleur | **Vérifie** : 422 si `password` est trop court ; sinon un objet nettoyé (`trim`), sans les champs inconnus (`role` disparaît), et typé |
| 3 | Query Builder | **Enregistre** : `INSERT ... VALUES ($1, $2, ...)` |

## Dans notre projet

- Le code : [`packages/framework/src/validation/`](../../packages/framework/src/validation/), un fichier par type, et `index.ts` qui exporte `v`, `Infer` et `ValidationError`.
- Les tests : `packages/framework/tests/validation-*.test.ts`, y compris des tests sur le **type** inféré (`expectTypeOf`), vérifiés par `npm run typecheck`.
- La documentation d'utilisation : [`_docs/framework.md`, section « Validation »](../framework.md#validation).
- Le corps de la requête est lu par le middleware `bodyParser` (partie de Mathis), qui remplit `ctx.body` en `unknown` : c'est l'entrée du validateur.
- Le sujet : [§ 2.6 La validation](../sujet.md#26-la-validation), et la règle transverse « toute écriture passe par la validation » ([§ 3.4](../sujet.md#34-règles-transverses)).

## Questions possibles en soutenance

**Les middlewares filtrent déjà les requêtes : à quoi sert le validateur ?**
Un middleware contrôle ce qui est commun à beaucoup de routes (jeton, rôle, débit, taille du corps), sans connaître le contenu attendu. Le validateur contrôle le contenu propre à une route (champs, types, limites), le nettoie et le type. `bodyParser` lit le corps ; le validateur le vérifie.

**Pourquoi un validateur alors que le projet est en TypeScript ?**
Les types disparaissent à l'exécution. TypeScript vérifie notre code, pas les données qu'un client envoie par le réseau. Le validateur fait la vérification à l'exécution, puis donne à TypeScript un type sûr.

**Comment le type de sortie du validateur devient-il le type d'entrée du contrôleur ?**
Chaque schéma porte son type de sortie (`Schema<Output>`). `parse()` renvoie ce type, et `Infer<typeof schema>` permet de le nommer. Le contrôleur appelle `schema.parse(body)` et reçoit directement une valeur typée, sans `as`.

**Que se passe-t-il si un client ajoute `"role": "admin"` au corps de l'inscription ?**
Rien : `v.object()` ne parcourt que les clés déclarées dans le schéma, et ne recopie qu'elles. Le champ `role` n'est jamais dans l'objet renvoyé.

**Pourquoi `check()` ne lève-t-il pas d'erreur, alors que `parse()` en lève une ?**
Pour rassembler toutes les erreurs : un objet appelle `check()` sur chaque champ et accumule les résultats. Si le premier champ invalide levait une erreur, le client ne verrait qu'une erreur à la fois.

**Comment l'erreur 422 arrive-t-elle au format unique de l'API ?**
`ValidationError` hérite de `HttpError`, avec le statut 422, le code `VALIDATION_ERROR` et la liste des erreurs dans `details`. Le kernel et `errorHandler` transforment déjà toute `HttpError` en réponse au format unique.

**Pourquoi refuser `NaN` alors que `typeof NaN === 'number'` ?**
`NaN` et `Infinity` sont de type `number` en JavaScript, mais ne sont pas des nombres utilisables. Le validateur vérifie aussi `Number.isFinite()`.

**À quoi sert `.coerce()`, et pourquoi n'est-il pas automatique ?**
Les paramètres d'URL (`?page=2`) et les formulaires ne transportent que des chaînes : `.coerce()` convertit `"2"` en `2`. Il n'est pas automatique parce qu'en JSON, recevoir `"2"` là où un nombre est attendu est une erreur du client qu'il faut signaler.

**Quelle différence entre `.optional()`, `.nullable()` et `.default()` ?**
Avec `.optional()`, la valeur peut manquer, et la clé reste absente de l'objet renvoyé : elle est facultative dans le type. Avec `.nullable()`, la clé doit être présente mais peut valoir `null`, comme une colonne SQL sans valeur. Avec `.default()`, une valeur absente est remplacée : la clé a toujours une valeur, et elle est obligatoire dans le type.

**Y a-t-il une conversion forcée dans le validateur ?**
Une seule, dans `ObjectSchema.check()` : TypeScript ne peut pas suivre une boucle sur les clés. Elle est sûre (chaque clé est validée par son schéma), commentée, et invisible pour le développeur qui utilise `parse()`.

## Pour aller plus loin

- [TypeScript : Type Erasure](https://www.typescriptlang.org/docs/handbook/2/basic-types.html#erased-types) : pourquoi les types n'existent plus à l'exécution.
- [TypeScript : Using type predicates](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#using-type-predicates) : les gardes de type (`value is T`), utilisées dans `v.enum()` à la place d'un `as`.
- [MDN : Prototype pollution](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/Prototype_pollution) : l'attaque contre laquelle `v.object()` se protège.

## Compris par

- [ ] Adrien
- [ ] Allan
- [ ] Mathis

## Quiz réussi par

Coché par Claude Code quand le membre obtient 10/10 au quiz de cette fiche (voir [`_quiz.md`](_quiz.md)).

- [ ] Adrien
- [ ] Allan
- [ ] Mathis
