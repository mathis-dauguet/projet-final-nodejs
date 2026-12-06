# Docker : image, conteneur, volume, réseau

| Auteur | Date | Catégorie |
| --- | --- | --- |
| Adrien | 2026-12-06 | Docker |

**En bref** : une image est un modèle figé, un conteneur est une copie de ce modèle qui tourne, un volume garde les données quand le conteneur disparaît, et un réseau permet aux conteneurs de se parler par leur nom.

## Explication

| Notion | C'est quoi | Analogie |
| --- | --- | --- |
| **Image** | Un mini-système Linux figé avec un programme déjà installé (`postgres:19`, `adminer`) | Le programme d'installation |
| **Conteneur** | Une copie de l'image qui tourne réellement, isolée du reste de la machine | Le programme lancé |
| **Volume** | Un espace de stockage géré par Docker, monté dans le conteneur | Le disque où sont rangées les données |
| **Réseau** | Un réseau virtuel où les conteneurs se joignent par leur nom | Un annuaire |

Les commandes de base :

```bash
docker pull postgres:19     # télécharge l'image, sans rien lancer
docker run … postgres:19    # crée un conteneur à partir de l'image et le démarre
                            # (fait le pull tout seul si l'image manque)
docker ps                   # liste les conteneurs qui tournent (-a : tous)
docker stop / start <nom>   # arrête / redémarre un conteneur existant
docker rm -f <nom>          # supprime le conteneur (pas le volume)
docker exec <nom> <cmd>     # lance une commande à l'intérieur du conteneur
```

**Le tag** (`:19` dans `postgres:19`) est la version de l'image. On fixe la version majeure plutôt que `latest` : les données d'une version majeure de PostgreSQL ne s'ouvrent pas avec une autre, et toute l'équipe doit avoir la même.

**Supprimer un conteneur ne supprime pas ses données** si elles sont dans un volume nommé : on peut recréer le conteneur et retrouver la base. Seul `docker volume rm` efface les données.

## Dans notre projet

- La base de développement : conteneur `carnet-voyage-db`, image `postgres:19`, volume `carnet-voyage-pgdata` ([README, section 3](../../README.md#3-lancer-postgresql-dans-docker)).
- Adminer : conteneur `carnet-voyage-adminer`, branché sur le réseau `carnet-voyage-net`.
- `docker exec` sert deux fois dans la section 3 du README, toujours dans le conteneur `carnet-voyage-db` qui tourne déjà : `pg_isready` pour attendre que la base accepte les connexions, puis `psql` pour créer les tables à partir de `schema.sql`.
- Le [`Dockerfile`](../../Dockerfile) décrit comment **construire** l'image de production de l'API.

## Questions possibles en soutenance

**Quelle différence entre une image et un conteneur ?**
L'image est le modèle figé, en lecture seule. Le conteneur est une instance de l'image qui tourne. On peut créer plusieurs conteneurs à partir de la même image.

**Si je supprime le conteneur de la base, je perds les données ?**
Non : elles sont dans le volume nommé `carnet-voyage-pgdata`, qui survit au conteneur. Il faut supprimer le volume pour les perdre.

**Pourquoi `postgres:19` et pas `postgres:latest` ?**
`latest` change avec le temps. Un nouveau `pull` pourrait passer à une version majeure dont le format de données est incompatible avec la base existante, et chaque membre pourrait avoir une version différente.

## Pour aller plus loin

- [Docker overview](https://docs.docker.com/get-started/docker-overview/) : la documentation officielle sur les images, conteneurs et volumes.

## Compris par

- [x] Adrien
- [ ] Allan
- [ ] Mathis

## Quiz réussi par

Coché par Claude Code quand le membre obtient 10/10 au quiz de cette fiche (voir [`_quiz.md`](_quiz.md)).

- [ ] Adrien
- [ ] Allan
- [ ] Mathis
