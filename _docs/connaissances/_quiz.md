# Quiz de connaissances — modèle

Ce fichier décrit comment Claude Code fait passer un quiz sur une fiche de connaissances. Il suffit de lui dire « lance un quiz ». Les questions ne sont stockées nulle part : elles sont générées à chaque quiz à partir de la fiche, donc elles changent d'une fois à l'autre.

## Déroulement

1. **Identifier le membre** qui passe le quiz (Adrien, Allan ou Mathis) avec `git config user.name`. Si le nom ne correspond pas clairement à un membre, le lui demander.
2. **Choisir la fiche** : la première du [sommaire](README.md) dont la case du membre n'est pas cochée dans « Quiz réussi par ». Si le membre demande une fiche précise, prendre celle-là. Si toutes ses cases sont cochées, le lui dire et proposer de repasser une fiche pour réviser, sans rien cocher.
3. **Annoncer la fiche et les règles** avant la première question : 10 questions, une ou plusieurs bonnes réponses à chaque fois, 10/10 pour réussir.
4. **Poser les 10 questions une par une, dans l'ordre.** Attendre la réponse avant de passer à la suivante. Ne jamais donner la réponse avant que le membre ait répondu.
5. **Après chaque réponse**, dire si elle est juste ou fausse, donner la bonne combinaison et une explication courte, en citant la partie de la fiche concernée.
6. **À la fin**, donner le score et la liste des questions manquées.
   - **10/10** : cocher la case du membre dans la section « Quiz réussi par » de la fiche et dans la colonne du sommaire, puis commiter sur la branche en cours (message en anglais, par exemple `docs: <membre> passed the <fiche> quiz`). Jamais sur `main` : si la branche en cours est `main`, demander sur quelle branche commiter.
   - **Moins de 10/10** : ne rien cocher, indiquer les parties de la fiche à relire, et proposer de repasser le quiz plus tard. Un nouveau quiz génère de nouvelles questions.

## Règles pour les questions

- **Les questions portent uniquement sur le contenu de la fiche**, et sur le code ou les sections du sujet qu'elle cite. Rien qui ne soit pas expliqué dans la fiche.
- **QCM de 3 à 5 propositions**, avec la consigne « (une ou plusieurs réponses) » sur **toutes** les questions, même quand une seule est bonne : la consigne ne doit pas donner d'indice.
- **Une réponse n'est juste que si la combinaison est exacte** : toutes les bonnes propositions, et aucune mauvaise.
- **Varier les questions** : définitions, « que se passe-t-il si… », lecture d'une commande ou d'un extrait de code du projet, et au moins deux questions inspirées de la section « Questions possibles en soutenance ».
- **Les mauvaises propositions doivent être plausibles**, pas des réponses absurdes.
- **Le membre répond par lettres** (par exemple `A, C`).

## Exemple de question

> **Question 3/10** — Quels index PostgreSQL crée-t-il automatiquement ? (une ou plusieurs réponses)
>
> - A. Un index pour chaque `PRIMARY KEY`
> - B. Un index pour chaque colonne `NOT NULL`
> - C. Un index pour chaque contrainte `UNIQUE`
> - D. Un index pour chaque clé étrangère (`REFERENCES`)

Après la réponse :

> ✅ Bonne réponse : **A, C**. PostgreSQL indexe automatiquement les clés primaires (`…_pkey`) et les contraintes `UNIQUE` (`…_key`), mais pas les clés étrangères (fiche, section « Explication »).
