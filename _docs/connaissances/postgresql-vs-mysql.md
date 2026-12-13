# PostgreSQL face à MySQL

| Auteur | Date | Catégorie |
| --- | --- | --- |
| Adrien | 2026-12-06 | PostgreSQL |

**En bref** : PostgreSQL est un serveur de base de données SQL, comme MySQL, qui tourne en local ou sur un serveur. Supabase n'est pas une autre base : c'est un service en ligne construit autour de PostgreSQL. Les différences avec MySQL portent surtout sur l'organisation, quelques mots-clés SQL et les paramètres liés (`$1` au lieu de `?`).

## Explication

### Présentation

PostgreSQL (souvent appelé « Postgres ») est un **système de gestion de base de données relationnelle**, libre et gratuit, développé depuis 1996 par une communauté indépendante : aucune entreprise ne le possède. Comme MySQL, il range les données dans des tables reliées entre elles et se pilote en SQL. Il est réputé pour respecter la norme SQL de près, pour sa fiabilité et pour ses fonctions avancées. C'est la base imposée par le sujet. Dans notre projet, elle tourne dans un conteneur Docker, et l'API s'y connecte avec le module `pg` à travers notre Query Builder.

**Points forts**

- **Fiable** : transactions complètes, contraintes (`CHECK`, `UNIQUE`, clés étrangères) toujours appliquées. Une donnée invalide est refusée plutôt que corrigée en silence, alors que MySQL tronque parfois sans prévenir selon sa configuration.
- **Proche de la norme SQL** : un vrai `BOOLEAN`, `TIMESTAMPTZ` avec fuseau horaire, un `GROUP BY` strict.
- **Riche en fonctions** : `RETURNING`, `ON CONFLICT`, index partiels, recherche plein texte intégrée, colonnes JSON (`JSONB`), tableaux.
- **Extensible** : on peut ajouter des types et des extensions (PostGIS pour la cartographie, pgvector pour l'IA).
- **Très répandu dans les projets modernes** : Supabase, Heroku et la plupart des hébergeurs le proposent.

**Points faibles**

- **Plus exigeant au départ** que MySQL : plus strict sur les types et le `GROUP BY`, avec une organisation en schémas en plus des bases.
- **Une connexion coûte cher** : chaque connexion est un processus du serveur, il faut donc un **pool de connexions** (des connexions ouvertes une fois puis réutilisées). Notre Query Builder s'en charge.
- **Un entretien à prévoir** : les lignes modifiées ou supprimées laissent des traces, que `VACUUM` nettoie. Il tourne automatiquement, mais il faut le connaître.
- **Moins présent sur les hébergements mutualisés bon marché**, historiquement tournés vers MySQL.
- **Un peu plus lent sur des lectures très simples et massives** ; l'écart s'inverse sur les requêtes complexes.

### Organisation

| | MySQL | PostgreSQL |
| --- | --- | --- |
| Port par défaut | 3306 | 5432 |
| Utilisateurs | users | roles (même principe) |
| Organisation | serveur → bases → tables | serveur → bases → **schémas** (`public` par défaut) → tables |
| Plusieurs bases dans une requête | possible | impossible : une connexion = une base |

### Les 7 différences de syntaxe utilisées dans le projet

| # | MySQL | PostgreSQL | Exemple dans le projet |
| --- | --- | --- | --- |
| 1 | `INT AUTO_INCREMENT` | `SERIAL` (ou `GENERATED … AS IDENTITY`) | `id SERIAL PRIMARY KEY` sur toutes les tables |
| 2 | `DATETIME` | `TIMESTAMPTZ` (date, heure **et** fuseau horaire) | `created_at TIMESTAMPTZ NOT NULL DEFAULT now()` |
| 3 | `ENUM('user', 'admin')` | `CHECK (... IN (...))` | `role VARCHAR(20) CHECK (role IN ('user', 'admin'))`, et `visibility` sur le même modèle |
| 4 | `` `nom` `` pour entourer un nom de colonne | `"nom"` (les apostrophes `'...'` sont réservées aux chaînes, et un nom sans guillemets passe en minuscules) | le Query Builder écrit `SELECT "title" FROM "journeys"` |
| 5 | paramètres liés `?` | `$1`, `$2`, `$3`… | le Query Builder numérote les valeurs : `WHERE "email" = $1` |
| 6 | `LAST_INSERT_ID()`, dans une 2e requête | `INSERT ... RETURNING id`, dans la même requête | `.insert({ name }).returning('id')` pour les tags, les étapes, les commentaires |
| 7 | `CAST(x AS SIGNED)` | `x::integer` | `COUNT(*)::integer` : sans ça, `pg` renvoie le total en chaîne (`"12"`), car `COUNT` donne un `bigint` ([`aggregate.ts`](../../packages/framework/src/database/aggregate.ts)) |

### Autres différences

| MySQL | PostgreSQL |
| --- | --- |
| `TINYINT(1)` | un vrai `BOOLEAN` |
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

**Pourquoi le Query Builder écrit-il `COUNT(*)::integer` ?**
`COUNT` renvoie un `bigint`, qui peut dépasser ce qu'un nombre JavaScript représente exactement : le module `pg` le renvoie donc en chaîne (`"12"`). La conversion `::integer` le fait arriver en vrai `number`, sans conversion côté TypeScript.

**Comment remplace-t-on un `ENUM` MySQL dans notre schéma ?**
Par une contrainte `CHECK (role IN ('user', 'admin'))` : PostgreSQL refuse toute autre valeur.

**Pourquoi un pool de connexions avec PostgreSQL ?**
Chaque connexion est un processus du serveur, coûteux à créer. Le pool garde quelques connexions ouvertes et les prête aux requêtes.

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
