# Le fichier `.env`

| Auteur | Date | Catégorie |
| --- | --- | --- |
| Adrien | 2026-12-06 | Configuration |

**En bref** : le `.env` contient la configuration et les secrets de chaque poste. Il n'est jamais commité. `.env.example` en est le modèle, commité et sans secret. Le fichier ne remplace aucune variable tout seul, et ses valeurs s'écrivent sans guillemets.

## Explication

- **`.env.example`** est versionné : il liste toutes les variables, avec des valeurs par défaut sans danger et des secrets vides.
- **`.env`** est la copie de chaque membre, avec ses propres secrets. Il est dans le `.gitignore` : le sujet exige « un fichier d'exclusion qui le prouve ».
- **Node ne lit pas le `.env` tout seul** : le script `dev` le charge avec `tsx watch --env-file=../../.env`. Sans cette option, `process.env` est vide et le kernel refuse de démarrer.

Deux pièges :

1. **Aucun remplacement de variable.** `DATABASE_URL=postgres://POSTGRES_USER:POSTGRES_PASSWORD@…` est lu tel quel : l'API essaierait de se connecter avec un utilisateur nommé « POSTGRES_USER ». Il faut écrire les valeurs elles-mêmes.
2. **Pas de guillemets.** Node les retire, mais `docker run --env-file` les garde : `POSTGRES_DB="dbcarnet_voyage"` créerait une base nommée `"dbcarnet_voyage"`, guillemets compris.

Générer un secret :

```bash
openssl rand -hex 32   # 64 caractères hexadécimaux, sans caractère à encoder dans une URL
```

## Dans notre projet

- [`.env.example`](../../.env.example) : le modèle.
- [`config.ts`](../../packages/framework/src/core/config.ts) : `loadConfig(process.env)` est le **seul endroit** qui lit l'environnement, et `checkConfig` refuse de démarrer en nommant chaque valeur fautive ([§ 2.2](../sujet.md#22-la-configuration)).
- [`apps/api/package.json`](../../apps/api/package.json) : le script `dev` et son `--env-file`.

## Questions possibles en soutenance

**Où sont les secrets, et comment prouvez-vous qu'ils ne sont pas dans le dépôt ?**
Dans des variables d'environnement, lues depuis le `.env` en développement et fournies par Docker Compose en production. Le `.env` est exclu par le `.gitignore`, et aucun secret n'a de valeur par défaut dans le code : `checkConfig` refuse de démarrer si `JWT_SECRET` manque.

**Pourquoi un secret par défaut est-il interdit ?**
Un secret écrit dans le code est publié avec le dépôt : n'importe qui pourrait signer des jetons valides. Le sujet le compte comme un secret en dur (−3 par secret).

## Pour aller plus loin

- [Node.js : options en ligne de commande](https://nodejs.org/api/cli.html) : la section `--env-file` décrit le chargement du `.env`.

## Compris par

- [x] Adrien
- [ ] Allan
- [ ] Mathis

## Quiz réussi par

Coché par Claude Code quand le membre obtient 10/10 au quiz de cette fiche (voir [`_quiz.md`](_quiz.md)).

- [ ] Adrien
- [ ] Allan
- [ ] Mathis
