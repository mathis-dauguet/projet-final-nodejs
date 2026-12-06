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

## Manques identifiés

Exigences de l'énoncé qui n'apparaissent dans aucune tâche ci-dessus. À attribuer.

| Manque | Référence | Proposition |
| --- | --- | --- |
| Les commentaires sont du texte brut, **échappé à l'affichage** | § 3.2 | C |
| **Tags** : la liste v2 doit les renvoyer, mais aucune tâche ne les crée ni ne les associe aux carnets | § 3.3 | à attribuer |
| **Application de `schema.sql`** à la base, en local et en production | § 2.12 | C (docker-compose) |
| **Compte administrateur** : sans lui, les rôles et le 403 ne peuvent pas être démontrés | § 3.1, § 6 | B |
| **Déconnexion** : rien à coder (le client abandonne le jeton), mais à documenter | § 3.1 | B |
| **Mot de passe jamais journalisé** : la journalisation ne doit pas écrire le corps des requêtes | § 2.9 | C |
| **README vérifié** : déploiement, justification écrite d'une éventuelle directive `@ts-expect-error` | § 2.11, § 6 | tous |
| Bonus **programmation fonctionnelle** (1 point), non attribué | § 4.3 | à décider |

## Points à trancher en équipe

Écarts ou ambiguïtés entre l'énoncé, cette répartition et le code déjà écrit. Rien n'est décidé : chaque point est à discuter ensemble.

1. **`@vitest/coverage-v8` n'est pas dans la liste des dépendances autorisées** (§ 5.2, malus de −3). L'énoncé exige pourtant un seuil de couverture bloquant (§ 2.10), que `vitest` seul ne fournit pas. La validation écrite du formateur (étape 0) est donc indispensable.
2. **Flux d'événements : socle ou bonus ?** Le § 2.3 demande qu'un contrôleur puisse répondre en « XML, HTML, texte brut, ou un flux d'événements ». La répartition ne prévoit le SSE qu'en bonus (§ 4.1). Il faut au minimum vérifier que le socle laisse cette porte ouverte.
3. **Inscription avec un courriel déjà pris** (§ 3.1) : l'énoncé demande un conflit qui « ne révèle pas si le compte existe déjà », alors qu'un statut 409 le révèle en lui-même. Deux lectures : 409 avec un message générique, ou réponse identique dans tous les cas.
4. **Carnet d'une autre utilisatrice : 404 ou 403 ?** Le § 2.9 impose 404 « et non 403 » pour ne pas révéler l'existence d'une ressource ; le § 3.2 parle d'un « accès refusé, et non une information sur l'existence ». Une seule règle à fixer pour toute l'API.
5. **Gestionnaire d'erreurs central attribué deux fois** : il figure dans les tâches de C, mais le kernel le fait déjà (message générique en production compris).
6. **Middlewares configurables depuis la configuration** (§ 2.5) : le type `Config` prévoit la limite de débit, mais rien pour la compression (taille minimale) ni la journalisation.
7. **En-têtes de sécurité** : ils font partie de la configuration, mais leurs valeurs sont fixées dans le code et ne se règlent pas depuis l'environnement. À confirmer comme suffisant pour le § 2.9.
8. **Conversion forcée dans le kernel** : `server.address() as AddressInfo` (`packages/framework/src/core/kernel.ts`). L'énoncé (§ 2.11) vise les types exposés à un tiers, pas ce code interne, mais un examinateur pourrait la relever.
