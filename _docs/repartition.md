# Répartition du travail

L'énoncé ([sujet.md](sujet.md)) fait foi. Cette répartition est une organisation interne : l'énoncé rappelle que **chaque membre doit pouvoir expliquer tout le projet**, y compris les parties écrites par les autres, et que le formateur peut interroger n'importe qui sur n'importe quelle partie.

Chaque membre coche ses tâches au fur et à mesure.

## Membre A — Allan : étape 0, noyau, routage et pipeline

### Étape 0 (à livrer en premier, car elle débloque B et C)

- [ ] Écrire au formateur pour faire valider par écrit `@vitest/coverage-v8`.
- [ ] Protéger `main` sur GitHub : PR obligatoire, une relecture, CI verte.
- [ ] `core/types.ts` : `Context`, `Handler`, `Middleware`, `Next`, la forme de `Response` et le type `Config`.
- [ ] `core/errors.ts` : `HttpError` et le format d'erreur unique `{ error: { code, message, details } }`.
- [ ] `core/response.ts` : l'interface des sérialiseurs (JSON par défaut, ouverture aux autres formats).
- [ ] Schéma SQL : users, journeys, steps, comments, tags, avec les index et la colonne de suppression logique.
- [ ] Squelette du README et création des dossiers de l'arborescence.

### Framework

- [ ] Module de configuration : lecture de l'environnement à un seul endroit, validation au démarrage avec un message nommant la valeur fautive, aucun secret par défaut.
- [ ] Kernel : démarrage, ouverture de la base, enregistrement des routes, arrêt propre.
- [ ] Registre de routes statique, vidable, avec la déclaration chaînable `.name()`.
- [ ] Groupes imbriqués : préfixe, middlewares et préfixe de nom.
- [ ] Erreur au démarrage si un nom de route est dupliqué.
- [ ] Compilation des motifs : `{param}`, plusieurs paramètres, `{nom}.json`, fin de chemin entière, littéraux.
- [ ] Priorité des routes statiques (via une `Map`), puis des dynamiques.
- [ ] 404, puis 405 avec l'en-tête `Allow`.
- [ ] Versionnement : version par défaut, version résolue exposée dans le contexte.
- [ ] Génération d'URL : même encodage que la résolution, erreur explicite si le nom ou un paramètre manque.
- [ ] Pipeline en oignon : ordre global, puis groupe, puis route.
- [ ] Robustesse du pipeline : capture des erreurs après `next`, réponse unique, erreurs asynchrones capturées.
- [ ] Sérialiseurs : JSON, texte, HTML et XML.
- [ ] Tests à 100 % sur tout ce qui précède.

Bonus : SSE.

## Membre B — Adrien : données, sécurité et fichiers

### Framework

- [ ] Validateur pour les chaînes : longueur minimale et maximale, expression régulière.
- [ ] Validateur pour les nombres : entiers et décimaux, bornes, signe.
- [ ] Validateur pour les booléens et les listes de valeurs autorisées.
- [ ] Validateur pour les tableaux et les objets imbriqués : champs optionnels, valeurs par défaut.
- [ ] Inférence du type de sortie, nettoyage des clés non déclarées, réponse 422 détaillée par champ.
- [ ] Query Builder, lecture : select, where, jointures internes et externes, orderBy, limit/offset, agrégations et group by.
- [ ] Query Builder, écriture : insert, update, delete, transactions, résultats typés, gestion du pool de connexions.
- [ ] Sécurité du Query Builder : valeurs toujours liées, liste blanche pour les colonnes et le tri.
- [ ] JWT signé et vérifié, expiration comprise.
- [ ] Hachage bcrypt avec un coût configurable.
- [ ] Middleware d'authentification et de rôle (401 contre 403).
- [ ] Parseur multipart maison.
- [ ] Upload : nom de fichier généré, taille et types contrôlés.
- [ ] Service de fichiers en streaming, avec refus de tout chemin forgé.
- [ ] Tests à 100 % sur tout ce qui précède.

### Métier

- [ ] Fonctionnalité 1 : inscription (409 qui ne révèle rien), connexion (réponse identique dans les deux cas d'échec), profil, mise à jour, avatar.

Bonus : interface readline.

## Membre C — Mathis : middlewares, infrastructure et métier principal

### Framework

- [ ] Limitation de débit : fenêtre glissante par IP, expiration événementielle, 429 avec `Retry-After`, aucune minuterie qui traîne.
- [ ] Journalisation : durée, IP, URL, user-agent, statut, nom de la route.
- [ ] Compression : négociée via `Accept-Encoding`, taille minimale, en-tête `Vary`.
- [ ] Lecture du corps de requête avec une taille limitée.
- [ ] CORS avec réponse au preflight.
- [ ] En-têtes de sécurité configurables.
- [ ] Gestionnaire d'erreurs central, avec un message générique en production.
- [ ] Tests à 100 % sur tout ce qui précède.

### Infrastructure

- [ ] `docker-compose.yml` : API, Postgres non exposé, volume nommé, `service_healthy`.
- [ ] Route `/health`.
- [ ] HTTPS sur un nom de domaine via un reverse proxy, et déploiement avec `up --wait`.
- [ ] Arrêt gracieux et redémarrage automatique.
- [ ] Hébergement réservé et payé pour un mois après la soutenance.

### Métier

- [ ] Liste des carnets : filtres, recherche, tri, pagination bornée, total renvoyé.
- [ ] CRUD des carnets, modification et suppression par la seule propriétaire.
- [ ] Étapes : ajout et réordonnancement.
- [ ] Commentaires : création, liste paginée, suppression logique.
- [ ] Versions v1 et v2 de la liste et du détail.
- [ ] Route de métriques.

Bonus : WebSocket.

Les exigences du sujet qui ne sont attribuées à personne et les points à trancher sont dans [questions-ouvertes.md](questions-ouvertes.md).
