# Connaissances de l'équipe

Le sujet exige que **chaque membre comprenne tout le projet**, y compris ce que les autres ont écrit et ce qu'une IA a produit (§ 5.3), et le formateur peut interroger n'importe qui sur n'importe quelle partie. Ce dossier partage ce que chacun apprend, pour que personne ne soit seul à savoir.

## Comment ça marche

- **Une fiche par notion**, dans ce dossier. Pour en créer une, copier [`_modele.md`](_modele.md) sous un nom parlant (`postgresql-index.md`, `docker-compose.md`…) et l'ajouter au sommaire ci-dessous.
- **Une fiche se complète** : si tu apprends quelque chose de plus sur une notion qui a déjà sa fiche, ajoute-le plutôt que d'en créer une autre.
- **La case « Compris par »** se coche quand tu as lu la fiche et que tu saurais l'expliquer en soutenance. La colonne du sommaire montre ce qui reste à apprendre.
- **La case « Quiz réussi par »** se coche quand tu obtiens 10/10 au quiz de la fiche : dis « lance un quiz » à Claude Code, qui génère les questions à partir de la fiche (voir [`_quiz.md`](_quiz.md)).
- Une PR qui introduit une notion nouvelle ajoute ou complète sa fiche (voir [conventions.md](../conventions.md#connaissances)).
- **Une question sans réponse ?** Ouvre une issue avec le modèle « Question / notion à documenter » : celui qui sait répond, et la réponse devient une fiche.
- **Claude Code propose les fiches** : le [`CLAUDE.md`](../../CLAUDE.md) du projet lui demande de proposer une fiche quand tu apprends ou demandes à comprendre une notion.
- **Trois commandes Claude Code** (dans [`.claude/skills/`](../../.claude/skills/)) :
  - `/quiz [fiche]` : passer le quiz d'une fiche ;
  - `/fiche [notion]` : créer ou compléter une fiche ;
  - `/progression [membre]` : voir les fiches qui restent à comprendre ou à réussir (`/progression équipe` pour les trois).

## Sommaire

| Fiche | Catégorie | Auteur | Compris par | Quiz réussi par |
| --- | --- | --- | --- | --- |
| [Docker : image, conteneur, volume, réseau](docker-image-conteneur-volume-reseau.md) | Docker | Adrien | Adrien | — |
| [Docker Compose et `docker run`](docker-compose.md) | Docker | Adrien | Adrien | — |
| [`localhost` ou nom de conteneur](localhost-ou-nom-de-conteneur.md) | Docker | Adrien | Adrien | — |
| [PostgreSQL face à MySQL](postgresql-vs-mysql.md) | PostgreSQL | Adrien | Adrien | — |
| [Les index PostgreSQL](postgresql-index.md) | PostgreSQL | Adrien | Adrien | — |
| [Le fichier `.env`](fichier-env.md) | Configuration | Adrien | Adrien | — |
| [Le monorepo : `apps/`, `packages/` et workspaces](monorepo-workspaces.md) | Node.js | Adrien | Adrien | — |
| [La couverture de tests et le seuil de 100 %](couverture-de-tests.md) | Tests | Adrien | — | — |
| [Le validateur : pourquoi en plus de TypeScript, et comment il marche](validateur.md) | Framework | Adrien | — | — |
| [Le Query Builder : pas un ORM, et comment il protège la base](query-builder.md) | Framework | Adrien | — | — |
| [Le jeton JWT, 401 contre 403, et le hachage bcrypt](jwt-et-mots-de-passe.md) | Framework | Adrien | — | — |
| [Le téléversement sûr : multipart, type réel, nom généré, chemin forgé](televersement.md) | Framework | Adrien | — | — |
| [Ne rien révéler : énumération de comptes, temps de réponse et limite d'essais](enumeration-de-comptes.md) | Sécurité | Adrien | — | — |
| [Middlewares, contrôleurs et erreurs HTTP](middlewares-et-erreurs.md) | Framework | Adrien | — | — |
| [Les routes de l'API et le versionnement v1 / v2](routes-et-versionnement.md) | API | Adrien | — | — |
