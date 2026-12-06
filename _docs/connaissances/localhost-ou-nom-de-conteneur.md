# `localhost` ou nom de conteneur

| Auteur | Date | Catégorie |
| --- | --- | --- |
| Adrien | 2026-12-06 | Docker |

**En bref** : depuis ta machine, on joint un conteneur par `localhost` et le port publié. Depuis un conteneur, `localhost` désigne le conteneur lui-même : on joint les autres conteneurs par leur nom, sur un réseau Docker commun.

## Explication

Chaque conteneur a son propre `localhost`. Quand Adminer, dans son conteneur, essaie `localhost:5432`, il cherche PostgreSQL chez lui, où il n'y en a pas : « Connection refused ».

```
Ta machine
├── API Node (npm run dev) ──► localhost:5432 ──► publié par -p ──► conteneur carnet-voyage-db
│
└── Réseau Docker « carnet-voyage-net »
    ├── conteneur carnet-voyage-adminer ──► carnet-voyage-db:5432 ──┐
    └── conteneur carnet-voyage-db  ◄──────────────────────────────┘
```

- **`-p 127.0.0.1:5432:5432`** publie le port 5432 du conteneur sur le port 5432 de ta machine, accessible seulement depuis ta machine (`127.0.0.1`).
- **Sur un réseau Docker créé par nous** (ou par Compose), Docker sert d'annuaire : le nom d'un conteneur (ou d'un service Compose) se résout vers son adresse.

**`HOST` de l'API** : avec `HOST=localhost`, l'API n'accepte que les connexions venant de la même machine, ce qui est plus sûr en développement. Dans un conteneur, elle doit écouter sur `0.0.0.0`, sinon rien d'extérieur au conteneur (reverse proxy, Docker) ne peut la joindre.

## Dans notre projet

| Qui se connecte | Où il tourne | Adresse de la base |
| --- | --- | --- |
| L'API (`npm run dev`) | sur la machine | `localhost:5432`, dans `DATABASE_URL` |
| Adminer | dans un conteneur | `carnet-voyage-db:5432` |
| L'API en production | dans un conteneur (Compose) | le nom du service de la base, par exemple `db:5432` |

- [`.env.example`](../../.env.example) : `DATABASE_URL` et `HOST`.
- [README, section Adminer](../../README.md#visualiser-la-base-avec-adminer-facultatif).

## Questions possibles en soutenance

**Pourquoi Adminer ne peut-il pas utiliser `localhost` pour joindre la base ?**
Parce que, dans le conteneur d'Adminer, `localhost` désigne Adminer lui-même. Il doit utiliser le nom du conteneur de la base, sur un réseau Docker partagé.

**Pourquoi la base n'est-elle pas exposée publiquement ?**
En développement, `-p 127.0.0.1:5432:5432` n'ouvre le port que sur la machine. En production, le sujet interdit d'exposer la base : seule l'API la joint, par le réseau interne de Compose, sans publier le port.

## Pour aller plus loin

- [Networking in Compose](https://docs.docker.com/compose/how-tos/networking/) : comment les services se trouvent par leur nom.

## Compris par

- [x] Adrien
- [ ] Allan
- [ ] Mathis

## Quiz réussi par

Coché par Claude Code quand le membre obtient 10/10 au quiz de cette fiche (voir [`_quiz.md`](_quiz.md)).

- [ ] Adrien
- [ ] Allan
- [ ] Mathis
