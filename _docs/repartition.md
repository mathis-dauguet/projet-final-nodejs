# Répartition du travail

L'énoncé ([sujet.md](sujet.md)) fait foi. Cette répartition est une organisation interne : elle ne dispense personne de comprendre le reste du projet (voir [conventions.md](conventions.md#compréhension-du-code)).

Chaque membre coche ses tâches au fur et à mesure.

## Membre A — Allan : étape 0, noyau, routage et pipeline

### Étape 0 (à livrer en premier, car elle débloque B et C)

- [ ] Écrire au formateur pour faire valider par écrit `@vitest/coverage-v8`.
- [ ] Protéger `main` sur GitHub : PR obligatoire, une relecture, CI verte.
- [x] `core/types.ts` : `Context`, `Handler`, `Middleware`, `Next`, la forme de `Response` et le type `Config`.
- [x] `core/errors.ts` : `HttpError` et le format d'erreur unique `{ error: { code, message, details } }`.
- [x] `core/response.ts` : l'interface des sérialiseurs (JSON par défaut, ouverture aux autres formats).
- [x] Schéma SQL : users, journeys, steps, comments, tags, avec les index et la colonne de suppression logique.
- [x] Squelette du README et création des dossiers de l'arborescence.

### Framework

- [x] Module de configuration : lecture de l'environnement à un seul endroit, validation au démarrage avec un message nommant la valeur fautive, aucun secret par défaut.
- [x] Kernel : démarrage, ouverture de la base, enregistrement des routes, arrêt propre.
- [x] Registre de routes statique, vidable, avec la déclaration chaînable `.name()`.
- [x] Groupes imbriqués : préfixe, middlewares et préfixe de nom.
- [x] Erreur au démarrage si un nom de route est dupliqué.
- [x] Compilation des motifs : `{param}`, plusieurs paramètres, `{nom}.json`, fin de chemin entière, littéraux.
- [x] Priorité des routes statiques (via une `Map`), puis des dynamiques.
- [x] 404, puis 405 avec l'en-tête `Allow`.
- [x] Versionnement : version par défaut, version résolue exposée dans le contexte.
- [x] Génération d'URL : même encodage que la résolution, erreur explicite si le nom ou un paramètre manque.
- [x] Pipeline en oignon : ordre global, puis groupe, puis route.
- [x] Robustesse du pipeline : capture des erreurs après `next`, réponse unique, erreurs asynchrones capturées.
- [x] Sérialiseurs : JSON, texte, HTML et XML.
- [x] Tests à 100 % sur tout ce qui précède.

Bonus : SSE.

## Membre B — Adrien : données, sécurité et fichiers

### Framework

- [x] Validateur pour les chaînes : longueur minimale et maximale, expression régulière.
- [x] Validateur pour les nombres : entiers et décimaux, bornes, signe.
- [x] Validateur pour les booléens et les listes de valeurs autorisées.
- [x] Validateur pour les tableaux et les objets imbriqués : champs optionnels, valeurs par défaut.
- [x] Inférence du type de sortie, nettoyage des clés non déclarées, réponse 422 détaillée par champ.
- [x] Query Builder, lecture : select, where, jointures internes et externes, orderBy, limit/offset, agrégations et group by.
- [x] Query Builder, écriture : insert, update, delete, transactions, résultats typés, gestion du pool de connexions.
- [x] Sécurité du Query Builder : valeurs toujours liées, liste blanche pour les colonnes et le tri.
- [x] JWT signé et vérifié, expiration comprise.
- [x] Hachage bcrypt avec un coût configurable.
- [x] Middleware d'authentification et de rôle (401 contre 403).
- [x] Parseur multipart maison.
- [x] Upload : nom de fichier généré, taille et types contrôlés.
- [x] Service de fichiers en streaming, avec refus de tout chemin forgé.
- [x] Tests à 100 % sur tout ce qui précède.

### Métier

- [x] Fonctionnalité 1 : inscription (409 qui ne révèle rien), connexion (réponse identique dans les deux cas d'échec), profil, mise à jour, avatar.

Bonus : interface readline — non retenu (décision d'Adrien, décembre 2026).

## Membre C — Mathis : middlewares, infrastructure et métier principal

### Framework

- [x] Limitation de débit : fenêtre glissante par IP, expiration événementielle, 429 avec `Retry-After`, aucune minuterie qui traîne.
- [x] Journalisation : durée, IP, URL, user-agent, statut, nom de la route.
- [x] Compression : négociée via `Accept-Encoding`, taille minimale, en-tête `Vary`.
- [x] Lecture du corps de requête avec une taille limitée.
- [x] CORS avec réponse au preflight.
- [x] En-têtes de sécurité configurables.
- [x] Gestionnaire d'erreurs central, avec un message générique en production.
- [x] Tests à 100 % sur tout ce qui précède.

### Infrastructure

- [x] `docker-compose.yml` : API, Postgres non exposé, volume nommé, `service_healthy`.
- [x] Route `/health`.
- [ ] HTTPS sur un nom de domaine via un reverse proxy, et déploiement avec `up --wait`.
- [x] Arrêt gracieux et redémarrage automatique.
- [ ] Hébergement réservé et payé pour un mois après la soutenance.

### Métier

- [ ] Liste des carnets : filtres, recherche, tri, pagination bornée, total renvoyé.
- [ ] CRUD des carnets, modification et suppression par la seule propriétaire.
- [ ] Étapes : ajout et réordonnancement.
- [ ] Commentaires : création, liste paginée, suppression logique.
- [ ] Versions v1 et v2 de la liste et du détail.
- [x] Route de métriques.

Bonus : WebSocket.

Les exigences du sujet qui ne sont attribuées à personne et les points à trancher sont dans [questions-ouvertes.md](questions-ouvertes.md).
