---
name: fiche
description: Crée ou complète une fiche de _docs/connaissances/ sur une notion (celle passée en argument, ou celle dont on vient de parler), à partir du modèle.
argument-hint: "[notion]"
---

# Créer ou compléter une fiche de connaissances

Argument reçu : `$ARGUMENTS`

1. **La notion** : celle passée en argument ; sans argument, celle dont on vient de parler dans la conversation. En cas de doute, demander laquelle.
2. **Vérifier le sommaire** [`_docs/connaissances/README.md`](../../../_docs/connaissances/README.md). Si la notion a déjà une fiche, **la compléter** au lieu d'en créer une autre, sans effacer ce qu'un autre membre a écrit.
3. **Nouvelle fiche** : copier [`_modele.md`](../../../_docs/connaissances/_modele.md) sous un nom parlant en minuscules avec des tirets (`couverture-de-tests.md`), remplir chaque section, et ajouter une ligne au sommaire (« Compris par » et « Quiz réussi par » à `—`).
   - **Auteur** : le membre identifié avec `git config user.name` (Adrien, Allan ou Mathis) ; lui demander en cas de doute.
   - **Date** : la date du jour, au format `AAAA-MM-JJ`.
   - **Contenu** : en français, pour un membre de l'équipe qui ne connaît pas la notion. Citer le code du projet et la section du sujet concernés, vérifier ce qui est affirmé (dans le code, ou en lançant une commande), et donner des questions possibles en soutenance **avec leurs réponses**.
4. **Ne rien cocher** dans « Compris par » sans que l'utilisateur le confirme, et ne jamais cocher « Quiz réussi par » (seul `/quiz` le fait).
5. **Montrer un résumé** de la fiche créée ou complétée, puis proposer de commiter sur la branche en cours (message en anglais, jamais sur `main`).
