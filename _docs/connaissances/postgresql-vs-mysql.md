# PostgreSQL face à MySQL

| Auteur | Date | Catégorie |
| --- | --- | --- |
| Adrien | 2026-12-06 | PostgreSQL |

**En bref** : PostgreSQL est un serveur de base de données SQL, comme MySQL, qui tourne en local ou sur un serveur. Supabase n'est pas une autre base : c'est un service en ligne construit autour de PostgreSQL. Les différences avec MySQL portent surtout sur l'organisation, quelques mots-clés SQL et les paramètres liés (`$1` au lieu de `?`).

## Explication

### Organisation

| | MySQL | PostgreSQL |
| --- | --- | --- |
| Port par défaut | 3306 | 5432 |
| Utilisateurs | users | roles (même principe) |
| Organisation | serveur → bases → tables | serveur → bases → **schémas** (`public` par défaut) → tables |
| Plusieurs bases dans une requête | possible | impossible : une connexion = une base |

### SQL

| MySQL | PostgreSQL |
| --- | --- |
| `AUTO_INCREMENT` | `SERIAL` ou `GENERATED … AS IDENTITY` |
| `` `nom` `` | `"nom"` (et les noms sans guillemets passent en minuscules) |
| `DATETIME` | `TIMESTAMPTZ` (avec fuseau horaire) |
| `TINYINT(1)` | un vrai `BOOLEAN` |
| `LAST_INSERT_ID()` | `INSERT … RETURNING id` : renvoie la ligne insérée |
| `LIKE` (casse selon la collation) | `LIKE` sensible à la casse, `ILIKE` insensible |
| `FULLTEXT` | `to_tsvector` / `to_tsquery`, avec un index GIN |
| `INDEX` dans le `CREATE TABLE` | interdit : `CREATE INDEX` à part |

### Paramètres liés avec le module `pg`

```ts
// mysql2 : ?          pg : $1, $2, $3…
await pool.query('SELECT * FROM users WHERE email = $1 AND role = $2', [email, role])
```

Les valeurs ne sont jamais concaténées dans la chaîne SQL : elles partent séparément, et PostgreSQL ne peut pas les interpréter comme du SQL. C'est ce qui protège de l'injection SQL.

### Client en ligne de commande

| MySQL | `psql` |
| --- | --- |
| `SHOW DATABASES;` | `\l` |
| `USE ma_base;` | `\c ma_base` |
| `SHOW TABLES;` | `\dt` |
| `DESCRIBE users;` | `\d users` |
| `exit` | `\q` |

## Dans notre projet

- [`schema.sql`](../../apps/api/database/schema.sql) : `SERIAL`, `TIMESTAMPTZ`, `CHECK`, index séparés, recherche plein texte.
- Le Query Builder (`packages/framework/src/database/`) numérote les paramètres `$1, $2…` en assemblant la requête et ne concatène jamais de valeur ([§ 2.7](../sujet.md#27-le-query-builder)). `returning()` utilise `RETURNING` pour que `insert`, `update` et `delete` renvoient les lignes écrites en une seule requête. Voir la fiche [Query Builder](query-builder.md).
- Le sujet interdit tout autre serveur de base que PostgreSQL ([§ 5.4](../sujet.md#54-ce-qui-est-interdit)).

## Questions possibles en soutenance

**Comment le Query Builder empêche-t-il l'injection SQL ?**
Toute valeur passe par un paramètre lié (`$1`, `$2`…) envoyé séparément de la requête. Les noms de colonnes et les critères de tri, qui ne peuvent pas être des paramètres, sont vérifiés contre une liste blanche.

**Comment récupérer l'identifiant d'une ligne qu'on vient d'insérer ?**
Avec `INSERT … RETURNING id` (ou `RETURNING *`), dans la même requête.

## Pour aller plus loin

- [Documentation PostgreSQL](https://www.postgresql.org/docs/current/) : la référence officielle.
- [node-postgres : queries](https://node-postgres.com/features/queries) : les requêtes paramétrées avec le module `pg`.

## Compris par

- [x] Adrien
- [ ] Allan
- [ ] Mathis

## Quiz réussi par

Coché par Claude Code quand le membre obtient 10/10 au quiz de cette fiche (voir [`_quiz.md`](_quiz.md)).

- [ ] Adrien
- [ ] Allan
- [ ] Mathis
