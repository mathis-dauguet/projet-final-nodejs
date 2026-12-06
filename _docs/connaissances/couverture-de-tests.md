# La couverture de tests et le seuil de 100 %

| Auteur | Date | Catégorie |
| --- | --- | --- |
| Adrien | 2026-12-06 | Tests |

**En bref** : la couverture mesure la part du code du framework que les tests exécutent réellement. Le sujet exige 100 %, et le seuil est réglé pour que `npm test` échoue en dessous. Le rapport est écrit dans le dossier `coverage/`, régénéré à chaque `npm test` et jamais commité.

## Explication

Pendant les tests, l'outil de couverture note chaque morceau de code exécuté. Il compte quatre choses :

| Mesure | Ce qu'elle compte |
| --- | --- |
| **Statements** (instructions) | chaque instruction exécutée au moins une fois |
| **Branches** | chaque chemin possible : le `if` **et** le `else`, chaque côté d'un `??`, d'un `?:`, d'un `&&`… |
| **Functions** | chaque fonction appelée au moins une fois |
| **Lines** (lignes) | chaque ligne exécutée au moins une fois |

Les **branches** sont les plus exigeantes. Dans `const host = env.HOST ?? '127.0.0.1'`, la ligne est couverte dès qu'un test la traverse, mais la branche n'est couverte que si un test fournit `HOST` **et** un autre ne le fournit pas. C'est ce qui oblige à tester les chemins d'erreur, pas seulement le cas qui marche.

**Le seuil bloquant** : dans `vitest.config.ts`, `thresholds` fixe les quatre mesures à 100. Si l'une descend en dessous, `npm test` échoue, donc `npm run check` et la CI échouent aussi. Sans seuil, la couverture ne serait qu'un chiffre affiché que personne ne regarde : le sujet le compte comme non conforme (−3).

**Le dossier `coverage/`** :

- `index.html` : le rapport lisible. On clique sur un fichier et chaque ligne apparaît en vert (exécutée) ou en rouge (jamais exécutée). Depuis WSL : `explorer.exe coverage/index.html`.
- `coverage-final.json`, `clover.xml` : le même rapport pour d'autres outils.
- les `.css`, `.js` et polices : la mise en forme du rapport.

Il est dans le `.gitignore` : il est régénéré à chaque `npm test`, et ses fichiers `.js` ne comptent donc pas comme du JavaScript dans les sources.

**Les fichiers vides** : un fichier qui ne contient que des types TypeScript (`core/types.ts`) ou que des réexportations (`index.ts`) n'a aucune instruction à exécuter, pas plus que les `.gitkeep` des dossiers encore vides. Le rapport les compte comme « empty files skipped » : il y en a 7 aujourd'hui.

## Dans notre projet

- [`vitest.config.ts`](../../vitest.config.ts) : `provider: 'v8'`, `include: ['packages/framework/src/**']` (seul le framework est mesuré), et `thresholds` à 100 pour les quatre mesures.
- [`package.json`](../../package.json) : `"test": "vitest run --coverage"`.
- État au 2026-12-06 : 100 % partout (357 instructions, 227 branches, 82 fonctions, 308 lignes ; 7 fichiers couverts, 7 fichiers vides).
- Le code métier (`apps/api`) n'est pas mesuré : le sujet n'exige que les tests du framework ([§ 2.10](../sujet.md#210-les-tests)).
- La mesure est faite par `@vitest/coverage-v8`, **absent de la liste des dépendances autorisées** : il attend la validation écrite du formateur ([questions ouvertes, point 1](../questions-ouvertes.md)).

## Questions possibles en soutenance

**Comment prouvez-vous que la couverture est bloquante ?**
Le seuil est fixé à 100 pour les lignes, fonctions, branches et instructions dans `vitest.config.ts`. On peut le démontrer en commentant un test : `npm test` échoue et nomme la mesure passée sous le seuil.

**Quelle différence entre une ligne couverte et une branche couverte ?**
Une ligne est couverte dès qu'elle est exécutée une fois. Une branche demande que chaque chemin d'une condition soit pris : pour un `if`, un test où la condition est vraie et un autre où elle est fausse.

**100 % de couverture veut-il dire que le code n'a pas de bug ?**
Non : cela veut dire que chaque morceau de code a été exécuté par un test, pas que chaque test vérifie le bon résultat. Un test sans assertion utile augmente la couverture sans rien prouver.

**Pourquoi le dossier `coverage/` n'est-il pas dans le dépôt ?**
Il est régénéré à chaque `npm test`. Le versionner n'apporterait rien, ajouterait du bruit à chaque commit, et y mettrait des fichiers `.js` alors que le sujet interdit le JavaScript dans les sources.

## Pour aller plus loin

- [Vitest : Coverage](https://vitest.dev/guide/coverage) : la configuration de la couverture et des seuils.

## Compris par

- [ ] Adrien
- [ ] Allan
- [ ] Mathis

## Quiz réussi par

Coché par Claude Code quand le membre obtient 10/10 au quiz de cette fiche (voir [`_quiz.md`](_quiz.md)).

- [ ] Adrien
- [ ] Allan
- [ ] Mathis
