# Le Query Builder : pas un ORM, et comment il protège la base

| Auteur | Date | Catégorie |
| --- | --- | --- |
| Adrien | 2026-12-08 | Framework |

**En bref** : un Query Builder assemble une requête SQL morceau par morceau (`select`, `where`, `join`...) puis l'exécute ; un ORM, lui, fait correspondre les tables à des objets avec leurs relations. Le sujet impose le premier et interdit le second. Le nôtre envoie toujours les valeurs en paramètres liés, n'accepte que des noms au format strict, et vérifie les lignes renvoyées avec le validateur.

## Explication

### Query Builder ou ORM

| | Query Builder | ORM |
| --- | --- | --- |
| Ce qu'il fait | assemble une requête SQL, puis l'exécute | fait correspondre les tables à des objets (`User`, `user.save()`, `user.journeys`) |
| Ce qu'on manipule | des requêtes | des « modèles » |
| Exemple Laravel | `DB::table('users')->where('email', $e)->first()` | Eloquent : `User::where('email', $e)->first()` |
| Exemple Node | Knex | Prisma, TypeORM, Sequelize |
| Dans le sujet | **exigé** (§ 2.7) | **interdit** (§ 5.4) |

Avec notre Query Builder, les relations ne sont pas automatiques : on écrit les jointures soi-même.

### Les deux protections contre l'injection SQL

1. **Les valeurs ne touchent jamais le texte SQL.** `where('title', '=', valeur)` produit `"title" = $1`, et la valeur part à côté, dans `values`. PostgreSQL reçoit le texte et les valeurs séparément : une valeur comme `' OR 1=1; DROP TABLE users; --` reste une simple chaîne à comparer. C'est vrai aussi pour `limit`, `offset` et le terme d'une recherche.
2. **Les noms suivent un format strict.** Un nom de table ou de colonne ne peut pas être un paramètre `$1` en SQL. Il doit donc contenir seulement des lettres, chiffres et `_` (et au plus un point, `table.colonne`), sinon le Query Builder lève une `QueryBuilderError` ; il est ensuite mis entre guillemets (`"created_at"`). Les opérateurs, les sens de tri, les fonctions d'agrégation et les langues de recherche passent par des listes fermées.

Le format strict empêche l'injection, mais pas un tri sur une colonne sensible (`?sort=password_hash`). Quand le client choisit une colonne, l'application la filtre d'abord avec une **liste blanche** du validateur (`v.enum([...])`).

Enfin, **aucune méthode n'accepte du SQL écrit par l'appelant** : « le constructeur assemble, il n'interprète pas ». Ce qui demanderait du SQL à la main (recherche plein texte, compteurs) a sa méthode dédiée.

### Immuable : une requête de base, plusieurs requêtes

Chaque méthode renvoie une nouvelle requête. La liste des carnets en profite : la même requête de base donne le **total** (`base.count()`) et une **page** (`base.orderBy(...).limit(20).get()`). `count()` garde les filtres, jointures et regroupements, et retire le tri et la pagination.

### Des résultats vérifiés, pas devinés

Le sujet demande que les données extérieures, y compris les **résultats de la base**, soient typées comme inconnues et vérifiées (§ 2.11). Sans schéma, `get()` renvoie `unknown[]`. Avec un schéma du validateur, chaque ligne est vérifiée et typée, et les colonnes non déclarées disparaissent. Une ligne qui ne correspond pas lève une `ResultError` : une 500, car c'est un bug du serveur.

Pour décrire une ligne, le validateur a `v.date()` (PostgreSQL renvoie les dates en objets `Date`) et `.nullable()` (une colonne sans valeur vaut `null`). `COUNT` et `SUM` sont convertis en nombres (`::integer`) : sans cela, `pg` les renverrait en chaînes.

### Les écritures protégées

- `update()` et `delete()` sans `where()` sont refusés : un oubli effacerait toute la table.
- Un `orderBy()` ou un `limit()` avant une écriture est refusé : le SQL l'ignorerait sans prévenir.
- `undefined` est ignoré, `null` vide la colonne : la sortie du validateur se passe telle quelle.
- `returning()` renvoie les lignes écrites dans la même requête, comme l'identifiant créé.

### Les transactions

`db.transaction(async (trx) => { ... })` : `BEGIN`, le travail, puis `COMMIT` ; en cas d'erreur, `ROLLBACK` et l'erreur est relancée. La connexion est toujours rendue au pool, ou détruite si elle ne répond plus. Dans la fonction, on passe par `trx.table()` : `db.table()` utiliserait une autre connexion, hors de la transaction.

### Le pool de connexions

Ouvrir une connexion PostgreSQL à chaque requête serait lent. `pg.Pool` garde quelques connexions ouvertes (10 par défaut) et les prête aux requêtes. Le kernel vérifie la base au démarrage (`SELECT 1` : l'API refuse de démarrer si elle ne répond pas) et ferme le pool à l'arrêt.

## Dans notre projet

- Le code : [`packages/framework/src/database/`](../../packages/framework/src/database/) (`identifier.ts` pour les noms, `condition.ts`, `aggregate.ts`, `query.ts`, `write.ts`, `execute.ts`, `database.ts`).
- Les tests : `packages/framework/tests/database-*.test.ts`, dont les tests d'injection. L'exécution est testée avec un faux pool : ni les tests ni la CI n'ont besoin de base.
- Dans l'API : `db` dans [`apps/api/src/database.ts`](../../apps/api/src/database.ts), passé au kernel dans `apps/api/src/kernel.ts`.
- La documentation d'utilisation : [`_docs/framework.md`, section « Base de données »](../framework.md#base-de-données).
- Le sujet : [§ 2.7 Le Query Builder](../sujet.md#27-le-query-builder).

## Questions possibles en soutenance

**Quelle différence entre votre Query Builder et un ORM ?**
Le Query Builder assemble une requête SQL et l'exécute ; il ne connaît ni modèles ni relations. Un ORM fait correspondre les tables à des objets avec leurs relations. Le sujet interdit les ORM.

**Comment empêchez-vous l'injection SQL dans une valeur ?**
Toute valeur part en paramètre lié (`$1`, `$2`...), séparément du texte SQL. PostgreSQL ne peut pas l'interpréter comme du SQL.

**Et dans un nom de colonne ou un critère de tri, qui ne peuvent pas être des paramètres ?**
Le nom doit respecter un format strict (lettres, chiffres, `_`), sinon une erreur est levée, puis il est mis entre guillemets. Le sens du tri n'accepte que `asc` ou `desc`. Et quand le client choisit la colonne, l'application la filtre avec une liste blanche (`v.enum`).

**Pourquoi `COUNT(DISTINCT ...)` dans la liste des carnets ?**
Avec deux jointures (étapes et commentaires), les lignes se multiplient : un carnet avec 3 étapes et 4 commentaires donne 12 lignes. `COUNT(DISTINCT steps.id)` compte chaque étape une seule fois.

**Comment renvoyez-vous le total avec une page ?**
La requête est immuable : la même requête de base donne `count()` (sans tri ni pagination, dans une sous-requête) et `limit().offset().get()`.

**Que se passe-t-il si une erreur survient au milieu d'une transaction ?**
`ROLLBACK` annule tout ce qui a été fait, l'erreur est relancée, et la connexion est rendue au pool (ou détruite si même le `ROLLBACK` échoue).

**Pourquoi vérifier les lignes renvoyées par votre propre base ?**
Le sujet demande de typer les résultats de base comme inconnus et de les vérifier. Un `as` ferait confiance à l'aveugle ; le schéma vérifie réellement, et retire les colonnes non déclarées comme `password_hash`.

**Pourquoi l'API refuse-t-elle de démarrer sans base ?**
Le kernel appelle `connect()` au démarrage, qui fait un `SELECT 1`. Mieux vaut échouer tout de suite avec un message clair que répondre 500 à chaque requête.

## Pour aller plus loin

- [node-postgres : queries](https://node-postgres.com/features/queries) : les requêtes paramétrées du module `pg`.
- [node-postgres : transactions](https://node-postgres.com/features/transactions) : pourquoi une transaction doit garder la même connexion.
- [node-postgres : pooling](https://node-postgres.com/features/pooling) : le pool de connexions.
- [OWASP : SQL Injection Prevention](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html) : les requêtes paramétrées et les listes blanches.

## Compris par

- [ ] Adrien
- [ ] Allan
- [ ] Mathis

## Quiz réussi par

Coché par Claude Code quand le membre obtient 10/10 au quiz de cette fiche (voir [`_quiz.md`](_quiz.md)).

- [ ] Adrien
- [ ] Allan
- [ ] Mathis
