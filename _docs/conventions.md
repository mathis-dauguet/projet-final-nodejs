# Conventions de l'équipe

Règles que l'équipe s'est fixées. Les règles imposées par le sujet ne sont pas recopiées ici : voir [Règles du sujet à garder en tête](#règles-du-sujet-à-garder-en-tête).

## Langues

- **Messages de commit en anglais**.
- **Commentaires dans le code en français**.
- **Descriptions de pull request en français**.

## Branches et pull requests

- On ne travaille jamais directement sur `main` : chaque tâche a sa branche `feat/<sujet>` (par exemple `feat/query-builder`), y compris pour la documentation.
- Tout passe par une pull request vers `main`, avec **une relecture** d'un autre membre et **la CI verte**.
- Avant d'ouvrir ou de mettre à jour une PR, lancer `npm run check` en local (vérification des types, tests avec 100 % de couverture, build).
- Le code est partagé en continu, par petites PR, plutôt qu'assemblé à la fin.

## Documenter ce qui change pour l'équipe

Un changement qui modifie la façon de travailler des autres (une commande, un prérequis comme « la base doit tourner », une variable d'environnement, un fichier d'un autre membre modifié) est **écrit dans la documentation** (README ou `_docs/`) **dans la même PR**, et rappelé dans la description de la PR. Personne ne doit dépendre d'un message oral pour le savoir.

## Compréhension du code

**Chaque membre doit pouvoir expliquer tout le code**, y compris celui des autres et celui produit avec une IA : le formateur peut interroger n'importe qui sur n'importe quelle partie. La relecture des PR sert donc aussi à comprendre le travail des autres, pas seulement à le valider.

## Connaissances

Ce que chacun apprend en travaillant (une notion, un outil, un choix d'architecture) va dans une fiche de [`_docs/connaissances/`](connaissances/README.md), pour que les deux autres puissent le comprendre aussi.

- **Une PR qui introduit une notion nouvelle ajoute ou complète sa fiche.** Le modèle de PR le rappelle.
- **Relire une PR, c'est aussi lire ses fiches**, puis cocher sa case « Compris par » quand on saurait l'expliquer en soutenance.

## Dépendances

Avant d'ajouter une dépendance, vérifier qu'elle figure dans la liste du sujet. `@vitest/coverage-v8` n'y est pas : il ne reste dans le projet qu'avec l'accord écrit du formateur (voir [questions-ouvertes.md](questions-ouvertes.md), points à trancher).

## Règles du sujet à garder en tête

Le sujet fait foi : ces liens renvoient vers ses sections plutôt que de les recopier.

- [§ 1 — L'organisation du travail](sujet.md#lorganisation-du-travail) : compréhension de l'ensemble, soutenance à trois.
- [§ 2.11 — Le build et les outils](sujet.md#211-le-build-et-les-outils) : règles de typage (mode strict, une seule directive de suppression d'erreur, données extérieures typées comme inconnues).
- [§ 5.2 — Dépendances autorisées](sujet.md#52-dépendances-autorisées) : la liste est limitative.
- [§ 5.3 — L'usage d'une intelligence artificielle](sujet.md#53-lusage-dune-intelligence-artificielle).
- [§ 5.4 — Ce qui est interdit](sujet.md#54-ce-qui-est-interdit).
- [§ 6 — Malus](sujet.md#malus).

## L'énoncé

[sujet.md](sujet.md) reprend mot pour mot le [PDF du sujet](carnet-voyage.pdf), remis en forme pour être lisible sur GitHub. En cas de doute, le PDF fait foi.
