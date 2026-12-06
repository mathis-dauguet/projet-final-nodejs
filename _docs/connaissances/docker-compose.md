# Docker Compose et `docker run`

| Auteur | Date | Catégorie |
| --- | --- | --- |
| Adrien | 2026-12-06 | Docker |

**En bref** : `docker run` lance un conteneur à la fois, avec toutes ses options sur la ligne de commande. Docker Compose décrit plusieurs conteneurs dans un fichier `docker-compose.yml` et les lance tous avec une seule commande. À ne pas confondre avec le `Dockerfile`, qui sert à **construire** une image.

## Explication

| Outil | Rôle |
| --- | --- |
| `Dockerfile` | La recette pour **construire une image** (ici, l'image de production de l'API) |
| `docker run` | **Lancer un conteneur**, options sur la ligne de commande |
| `docker-compose.yml` | **Décrire plusieurs conteneurs** (images, ports, volumes, variables, dépendances) dans un fichier versionné |

Avec Compose :

```bash
docker compose up -d     # crée et démarre tous les services du fichier
docker compose down      # les arrête et les supprime (les volumes nommés restent)
docker compose ps        # état des services
```

Ce que Compose apporte par rapport à plusieurs `docker run` :

- **une seule commande** au lieu d'une par conteneur ;
- **un réseau créé automatiquement** : chaque service joint les autres par le nom du service (`db`, `api`…), sans `docker network create` ;
- **l'ordre de démarrage** : avec un `healthcheck` sur la base et `depends_on: condition: service_healthy` sur l'API, l'API attend que la base soit prête ;
- **une configuration partagée** : le fichier est versionné, toute l'équipe et le serveur ont la même.

**Une image par programme** : on ne met pas PostgreSQL et Adminer dans la même image. Chaque programme a son conteneur, et Compose les fait travailler ensemble.

## Dans notre projet

- Le [`Dockerfile`](../../Dockerfile) construit l'image de production de l'API (non-root, sans les sources TypeScript).
- Le `docker-compose.yml` reste à écrire (tâche de Mathis, voir la [répartition](../repartition.md)). Le sujet exige l'API, PostgreSQL non exposé, un volume nommé et un contrôle de santé qui fait échouer le déploiement ([§ 2.12](../sujet.md#212-le-déploiement)).
- En attendant, le [README](../../README.md#3-lancer-postgresql-dans-docker) utilise des `docker run`. Un profil de développement (`docker compose --profile dev up -d`) pourrait plus tard lancer la base et Adminer.

## Questions possibles en soutenance

**Quelle différence entre le `Dockerfile` et le `docker-compose.yml` ?**
Le `Dockerfile` construit une image. Le `docker-compose.yml` décrit quels conteneurs lancer à partir de quelles images, et comment ils sont reliés (réseau, volumes, variables, ordre de démarrage).

**Comment l'API sait-elle que la base est prête au démarrage ?**
La base a un `healthcheck` (par exemple `pg_isready`), et l'API déclare `depends_on` avec `condition: service_healthy` : Compose attend que la base soit déclarée saine avant de lancer l'API.

**Que fait `docker compose up --wait` ?**
Il attend que tous les services soient sains, et échoue sinon. C'est ce qui permet au déploiement d'échouer si la santé est mauvaise au démarrage, comme l'exige le sujet.

## Pour aller plus loin

- [Docker Compose overview](https://docs.docker.com/compose/) : la documentation officielle.
- [Control startup order](https://docs.docker.com/compose/how-tos/startup-order/) : `depends_on` et `service_healthy`.

## Compris par

- [x] Adrien
- [ ] Allan
- [ ] Mathis

## Quiz réussi par

Coché par Claude Code quand le membre obtient 10/10 au quiz de cette fiche (voir [`_quiz.md`](_quiz.md)).

- [ ] Adrien
- [ ] Allan
- [ ] Mathis
