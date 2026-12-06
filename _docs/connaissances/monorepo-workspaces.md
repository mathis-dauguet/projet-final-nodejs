# Le monorepo : `apps/`, `packages/` et workspaces

| Auteur | Date | Catégorie |
| --- | --- | --- |
| Adrien | 2026-12-06 | Node.js |

**En bref** : un monorepo réunit plusieurs paquets dans un seul dépôt. `packages/` contient les bibliothèques (le framework), `apps/` les applications qu'on lance (l'API). Les workspaces npm relient les paquets entre eux sans publication.

## Explication

```
package.json          "workspaces": ["packages/*", "apps/*"]
packages/framework/   bibliothèque réutilisable, sans code métier
apps/api/             application, qui importe "framework"
```

- **`apps/` et `packages/` sont au pluriel** parce qu'ils peuvent accueillir plusieurs paquets : un front-end irait dans `apps/web` sans rien réorganiser. C'est une convention répandue (Turborepo, Nx, pnpm…), et ce sont les noms imposés par le sujet.
- **Les workspaces** : à `npm install`, npm crée dans `node_modules/` un lien vers `packages/framework`. `import { Kernel } from 'framework'` dans l'API lit donc directement le code du framework : une modification est visible tout de suite, sans étape de publication.
- **`-w`** lance un script dans un workspace précis : `npm run dev -w api` lance le script `dev` de `apps/api`.
- **Un seul `package-lock.json`**, à la racine, fige les versions de tout le monorepo.

## Dans notre projet

- [`package.json`](../../package.json) racine : les workspaces et les scripts communs (`dev`, `typecheck`, `test`, `build`, `check`).
- [`apps/api/package.json`](../../apps/api/package.json) : `"framework": "*"` dans les dépendances.
- [`packages/framework/package.json`](../../packages/framework/package.json) : `"exports": { ".": "./src/index.ts" }`, le point d'entrée du framework.
- Le sujet exige la séparation : le framework ne connaît rien du métier, l'API ne contient aucune partie technique ([§ 1](../sujet.md#1-objectif-du-projet), [§ 2.11](../sujet.md#211-le-build-et-les-outils)).

## Questions possibles en soutenance

**Comment l'API voit-elle une modification du framework sans publication ?**
Grâce aux workspaces npm : `node_modules/framework` est un lien vers `packages/framework`, et le paquet exporte directement ses sources TypeScript (`./src/index.ts`).

**Pourquoi séparer `packages/framework` et `apps/api` ?**
Le framework doit être réutilisable par n'importe quel développeur pour une autre API : il ne doit rien savoir du carnet de voyage. L'API, elle, n'écrit aucune mécanique technique et utilise seulement ce que le framework expose.

## Pour aller plus loin

- [npm workspaces](https://docs.npmjs.com/cli/using-npm/workspaces) : la documentation officielle.

## Compris par

- [x] Adrien
- [ ] Allan
- [ ] Mathis

## Quiz réussi par

Coché par Claude Code quand le membre obtient 10/10 au quiz de cette fiche (voir [`_quiz.md`](_quiz.md)).

- [ ] Adrien
- [ ] Allan
- [ ] Mathis
