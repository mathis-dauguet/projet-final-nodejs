---
name: progression
description: Affiche, pour un membre (Adrien, Allan ou Mathis), les fiches de _docs/connaissances/ pas encore comprises ou dont le quiz n'est pas réussi. Argument facultatif : le prénom du membre.
argument-hint: "[membre]"
---

# Progression d'un membre sur les fiches de connaissances

Argument reçu : `$ARGUMENTS`

1. **Le membre** : celui passé en argument ; sans argument, celui identifié avec `git config user.name`. Avec l'argument `équipe`, faire le tableau pour les trois membres.
2. **Lire chaque fiche** listée dans le sommaire [`_docs/connaissances/README.md`](../../../_docs/connaissances/README.md), et relever ses cases « Compris par » et « Quiz réussi par ». Les cases des fiches font foi si le sommaire n'est pas à jour.
3. **Afficher un tableau** : fiche, compris (✅ ou ❌), quiz réussi (✅ ou ❌), puis le total (par exemple « Compris : 5/8, quiz : 2/8 »).
4. **Conseiller la suite** : la prochaine fiche à lire, et proposer `/quiz <fiche>` pour la première fiche comprise dont le quiz n'est pas réussi.
5. **Ne rien modifier.** Si le sommaire et les fiches ne concordent pas, le signaler et proposer de corriger le sommaire.
