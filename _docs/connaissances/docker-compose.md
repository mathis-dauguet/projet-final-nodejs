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
- Le [`docker-compose.yml`](../../docker-compose.yml) lance PostgreSQL, l'API, Loki et Grafana Alloy. Les images Loki et Alloy sont construites depuis leurs Dockerfiles respectifs dans [`observability/`](../../observability/), qui intègrent leurs configurations pour éviter des montages de fichiers depuis l'hôte. PostgreSQL reste sur un réseau interne avec un volume nommé, et le contrôle de santé de l'API fait échouer le déploiement si elle ne répond pas ([§ 2.12](../sujet.md#212-le-déploiement)).
- Grafana Alloy collecte les journaux des conteneurs marqués par le projet en lisant le socket Docker de l'hôte, puis les envoie à Loki. Le socket permet un accès privilégié au démon Docker ; Alloy et Loki restent donc sans port publié. Loki rejoint aussi le réseau externe partagé avec la ressource Grafana, où il est joignable sous l'alias unique `carnet-voyage-loki`. La source Loki s'ajoute dans Grafana avec l'URL `http://carnet-voyage-loki:3100`.
- Le [README](../../README.md#3-lancer-postgresql-dans-docker) conserve une procédure `docker run` pour démarrer PostgreSQL seul. Adminer n'est pas inclus dans Compose ; il pourrait être ajouté plus tard avec un profil de développement.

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
