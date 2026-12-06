# Conventions de l'équipe

## Langues

- **Messages de commit en anglais**.
- **Commentaires dans le code en français**.

## Branches et pull requests

- On ne travaille jamais directement sur `main` : chaque tâche a sa branche `feat/<sujet>` (par exemple `feat/query-builder`), y compris pour la documentation.
- Tout passe par une pull request vers `main`, avec **une relecture** d'un autre membre et **la CI verte**.
- Avant d'ouvrir ou de mettre à jour une PR, lancer `npm run check` en local (vérification des types, tests avec 100 % de couverture, build).
- Le code est partagé en continu, par petites PR, plutôt qu'assemblé à la fin (§ 1 de l'énoncé).

## Compréhension du code

L'énoncé (§ 1 et § 5.3) est clair : **chaque membre doit pouvoir expliquer tout le code**, y compris celui des autres et celui produit avec une IA. Un code qu'un membre ne sait pas expliquer coûte un malus de −3. La relecture des PR sert donc aussi à comprendre le travail des autres.

## Dépendances autorisées (§ 5.2)

La liste est **limitative** : toute autre dépendance rend le projet non conforme (−3).

- développement et outillage : `typescript`, `@types/node`, `rolldown`, `vitest`, `tsx` ;
- production : `pg`, `@types/pg`, `bcryptjs`, `jsonwebtoken`, `@types/jsonwebtoken` ;
- `@types/bcryptjs` reste autorisé, mais il est inutile : les versions récentes de `bcryptjs` fournissent leurs types.

`@vitest/coverage-v8` n'est pas dans la liste : il ne reste dans le projet qu'avec l'accord écrit du formateur (voir [questions-ouvertes.md](questions-ouvertes.md), points à trancher).

Avant d'ajouter une dépendance, vérifier qu'elle est dans cette liste.

## Interdits (§ 5.4)

- Un framework tiers, un ORM, un validateur tiers, un logger tiers, un bundler autre que `rolldown`, un exécuteur de tests autre que `vitest`.
- Un conteneur d'injection de dépendances : les dépendances s'obtiennent par `import` et par les options des routes.
- Un serveur de base de données autre que PostgreSQL.
- Du JavaScript dans les sources : tout est en TypeScript, en mode strict.
- Committer `node_modules`, la sortie de build, la base de données, les fichiers téléversés ou les secrets (`.env`).

## TypeScript (§ 2.11)

- Mode strict, sans désactivation partielle.
- Une directive de suppression d'erreur (`@ts-expect-error`…) compte comme un contournement : au maximum une fois dans tout le projet, avec une justification écrite dans le README.
- Les données venant de l'extérieur (corps de requête, résultat de base, configuration) sont typées `unknown` et vérifiées avant usage. Pas de `any`.

## L'énoncé

[sujet.md](sujet.md) reprend mot pour mot le [PDF du sujet](carnet-voyage.pdf.pdf), remis en forme pour être lisible sur GitHub. En cas de doute, le PDF fait foi.
