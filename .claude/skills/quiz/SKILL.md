---
name: quiz
description: Fait passer un quiz de 10 QCM sur une fiche de _docs/connaissances/ et coche « Quiz réussi par » à 10/10. Argument facultatif : le nom d'une fiche (par exemple postgresql-index).
argument-hint: "[fiche]"
---

# Quiz sur une fiche de connaissances

Suivre **exactement** le déroulement et les règles de [`_docs/connaissances/_quiz.md`](../../../_docs/connaissances/_quiz.md). Le lire en entier avant de commencer : il fait foi, ce fichier ne fait que le lancer.

Argument reçu : `$ARGUMENTS`

- **Sans argument** : choisir la première fiche du sommaire dont la case « Quiz réussi par » du membre n'est pas cochée.
- **Avec un argument** : prendre la fiche correspondante dans `_docs/connaissances/` (nom de fichier avec ou sans `.md`, ou titre approchant). Si aucune fiche ne correspond, le dire et lister les fiches disponibles.
