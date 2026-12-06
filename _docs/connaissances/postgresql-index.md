# Les index PostgreSQL

| Auteur | Date | Catégorie |
| --- | --- | --- |
| Adrien | 2026-12-06 | PostgreSQL |

**En bref** : un index est une structure triée, à part de la table, qui permet à PostgreSQL de trouver des lignes sans lire toute la table. Il accélère les lectures et ralentit un peu les écritures.

## Explication

Sans index, pour `WHERE author_id = 3`, PostgreSQL lit toutes les lignes de la table (`Seq Scan`). Avec un index sur `author_id`, il cherche la valeur dans l'index, trié et donc rapide à parcourir, qui lui donne l'adresse des lignes concernées (`Index Scan`). Comme l'index à la fin d'un livre : « PostgreSQL… page 142 ».

- **L'index ne contient pas les lignes**, seulement la valeur indexée et l'adresse de la ligne. L'index classique est un arbre trié (B-tree).
- **PostgreSQL décide seul** de l'utiliser ou non. Sur une petite table, lire toute la table est souvent plus rapide : l'effet d'un index se voit quand la table grossit. `EXPLAIN` montre le chemin choisi.
- **Chaque `INSERT`, `UPDATE` et `DELETE` met aussi les index à jour** : on n'indexe que les colonnes utilisées dans les `WHERE`, `ORDER BY` et `JOIN` fréquents.
- **Certains index sont créés automatiquement** : chaque `PRIMARY KEY` (`…_pkey`) et chaque contrainte `UNIQUE` (`…_key`).
- **En PostgreSQL, un index simple se crée à part**, avec `CREATE INDEX`, et non dans le `CREATE TABLE` comme en MySQL.

Deux sortes d'index propres à PostgreSQL :

- **l'index partiel** (`… WHERE deleted_at IS NULL`) ne contient que les lignes qui vérifient la condition : plus petit, plus rapide, adapté à la suppression logique ;
- **l'index GIN sur `to_tsvector('french', …)`** sert à la recherche plein texte, en tenant compte de la langue (« voyager » trouve « voyage »).

Un index n'est utilisé que si la requête reprend **exactement** son expression. Pour la recherche plein texte :

```sql
WHERE to_tsvector('french', title || ' ' || summary) @@ plainto_tsquery('french', $1)
```

## Dans notre projet

Les index du [`schema.sql`](../../apps/api/database/schema.sql), chacun pour un usage du sujet ([§ 3.2](../sujet.md#32-fonctionnalité-2--carnets-étapes-et-commentaires)) :

| Index | Usage |
| --- | --- |
| `journeys_author_idx` | filtrer les carnets par auteur |
| `journeys_visibility_idx` (partiel) | filtrer par visibilité, carnets non supprimés |
| `journeys_created_at_idx` | trier par date de création |
| `journeys_search_idx` (GIN) | recherche plein texte sur le titre et le résumé |
| `steps_journey_position_idx` | étapes d'un carnet dans l'ordre |
| `comments_journey_created_idx` (partiel) | commentaires d'un carnet, du plus ancien au plus récent, sans les supprimés |
| `journey_tags_tag_idx` | carnets portant un tag |

Le sujet ne demande pas d'index : c'est un choix de l'équipe (étape 0 de la [répartition](../repartition.md)).

## Questions possibles en soutenance

**Pourquoi ne pas indexer toutes les colonnes ?**
Chaque index ralentit les `INSERT`, `UPDATE` et `DELETE`, puisqu'il faut le mettre à jour, et prend de la place. Un index sur une colonne qu'on ne filtre, ne trie et ne joint jamais ne sert à rien : PostgreSQL ne l'utilisera pas.

**Qu'est-ce qu'un index partiel, et pourquoi en avoir mis ?**
Un index qui ne contient que les lignes vérifiant une condition, ici `deleted_at IS NULL`. Les listes n'affichent jamais les lignes supprimées : l'index ne garde que celles qui comptent, il est plus petit et plus rapide.

**Comment savoir si un index est utilisé ?**
Avec `EXPLAIN` (ou `EXPLAIN ANALYZE`) devant la requête : `Index Scan` indique qu'il passe par l'index, `Seq Scan` qu'il lit toute la table.

## Pour aller plus loin

- [Indexes](https://www.postgresql.org/docs/current/indexes.html) : le chapitre de la documentation officielle.
- [Partial Indexes](https://www.postgresql.org/docs/current/indexes-partial.html) : les index partiels.
- [Using EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html) : lire le plan d'une requête.

## Compris par

- [x] Adrien
- [ ] Allan
- [ ] Mathis

## Quiz réussi par

Coché par Claude Code quand le membre obtient 10/10 au quiz de cette fiche (voir [`_quiz.md`](_quiz.md)).

- [ ] Adrien
- [ ] Allan
- [ ] Mathis
