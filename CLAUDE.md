# Instructions pour Claude Code — projet carnet de voyage

Ce fichier est lu au début de chaque session, par chaque membre de l'équipe (Adrien, Allan, Mathis). Il fixe les règles communes ; les préférences propres à chacun restent dans son `CLAUDE.md` personnel.

## Le projet

Un framework HTTP Node.js écrit from scratch en TypeScript (`packages/framework`) et une API de carnet de voyage partagé construite uniquement avec lui (`apps/api`). Installation et commandes : [README.md](README.md). Documentation : [`_docs/`](_docs/).

## L'énoncé fait foi

- L'énoncé est [`_docs/sujet.md`](_docs/sujet.md), remis en forme depuis [`_docs/carnet-voyage.pdf`](_docs/carnet-voyage.pdf). En cas de doute, le PDF fait foi.
- Quand une demande, une tâche de la [répartition](_docs/repartition.md), la documentation ou le code existant ne correspond pas à l'énoncé ou le contredit, **le signaler à l'utilisateur au lieu de trancher seul**. Les points à discuter en équipe vont dans [`_docs/questions-ouvertes.md`](_docs/questions-ouvertes.md).
- Le framework ne contient aucun code métier, et l'API ne contient aucune partie technique : elle n'utilise que ce que le framework expose.

## Règles de l'équipe

Le détail est dans [`_docs/conventions.md`](_docs/conventions.md). L'essentiel :

- **Messages de commit en anglais, commentaires dans le code en français, descriptions de pull request en français.**
- **Jamais de travail direct sur `main`** : une branche `feat/<sujet>` par tâche, puis une pull request avec une relecture et la CI verte.
- **`npm run check`** (types, tests à 100 % de couverture, build) doit passer avant d'ouvrir ou de mettre à jour une PR.
- **Aucune dépendance hors de la liste du § 5.2** de l'énoncé : la liste est limitative, toute autre dépendance rend le projet non conforme.
- **Aucun secret dans le dépôt** : les secrets vont dans `.env`, jamais commité ; `.env.example` n'en contient aucun.
- **Ce qui change pour l'équipe est écrit dans la documentation**, dans la même PR : nouvelle commande, nouveau prérequis, variable d'environnement, fichier d'un autre membre modifié. Ne jamais compter sur l'utilisateur pour « prévenir » les autres : mettre à jour le README ou `_docs/`, et le rappeler dans la description de la PR.
- **Mode strict TypeScript**, données extérieures typées `unknown` et vérifiées, pas de `any`, pas de directive de suppression d'erreur sans en parler à l'équipe (une seule autorisée dans tout le projet, justifiée dans le README).

## Fiches de connaissances

Chaque membre doit pouvoir expliquer tout le projet en soutenance, y compris le code produit avec une IA (§ 5.3). Ce que l'un apprend doit donc être partagé dans [`_docs/connaissances/`](_docs/connaissances/README.md).

- **Quand l'utilisateur demande d'expliquer une notion, ou découvre quelque chose de nouveau** (technique, outil, choix d'architecture), **proposer de créer ou de compléter une fiche**. Ne pas l'écrire sans son accord.
- **Vérifier d'abord le sommaire** [`_docs/connaissances/README.md`](_docs/connaissances/README.md) : si la notion a déjà une fiche, proposer de la compléter plutôt que d'en créer une autre.
- **Une nouvelle fiche part de** [`_modele.md`](_docs/connaissances/_modele.md), avec l'utilisateur comme auteur et la date du jour, et s'ajoute au sommaire.
- **Les fiches sont en français**, écrites pour un membre de l'équipe qui ne connaît pas la notion, avec des questions de soutenance et leurs réponses.
- **« Compris par »** : ne cocher que la case de l'utilisateur, et seulement s'il le confirme.
- Quand une PR introduit une notion nouvelle, rappeler d'ajouter ou de compléter sa fiche (le modèle de PR le prévoit).
- Commandes du projet (dossier `.claude/skills/`) : `/fiche [notion]` pour créer ou compléter une fiche, `/progression [membre]` pour voir ce qui reste à apprendre, `/quiz [fiche]` pour un quiz.

## Quiz

Quand l'utilisateur demande un quiz (« lance un quiz », « quiz sur les index »…), **suivre exactement** [`_docs/connaissances/_quiz.md`](_docs/connaissances/_quiz.md) : une fiche dont sa case « Quiz réussi par » n'est pas cochée, 10 questions générées à partir de cette fiche, posées une par une **avec l'outil `AskUserQuestion`** (choix multiples, 4 propositions), 10/10 pour cocher sa case.
