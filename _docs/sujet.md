# Framework Node.js — Sujet du projet final

> Texte du sujet remis en forme depuis le PDF [carnet-voyage.pdf.pdf](carnet-voyage.pdf.pdf), sans modification du contenu (coquilles d'origine comprises). En cas de doute, le PDF fait foi.

## 1. Objectif du projet

L'objectif de ce projet est de vous faire concevoir un framework HTTP Node.js from scratch, sans bibliothèque externe.

Vous n'écrivez pas une application : vous écrivez le framework sur lequel une application sera écrite. Le framework doit être conçu proprement, afin de pouvoir être utilisé par n'importe quel développeur souhaite ensuite créer une API HTTP sur Node.js, en TypeScript.

Le projet se décompose en deux parties :

- `packages/framework` — le framework lui-même, réutilisable, sans aucun code métier ;
- `apps/api` — une implémentation métier complète, écrite uniquement avec le framework que vous livrez.

La séparation est une exigence : le framework ne connaît rien de votre domaine métier, et l'application métier ne contient aucune partie technique. Elle ne fait qu'utiliser ce que le framework expose.

### L'organisation du travail

Le projet est réalisé par groupe de trois membres, et la note est celle du groupe. Chaque membre est pleinement responsable de l'intégralité du livrable.

Cela signifie que :

- les trois membres contributeurs du même dépôt, et le code est partagé en continu plutôt qu'assemblé à la fin ;
- chacun doit comprendre l'ensemble du projet, et pas seulement la partie qu'il a écrite. Le framework est un tout cohérent : une route qui ne fonctionne que parce qu'un autre membre a écrit le routeur ne fonctionne pas ;
- la répartition du travail est libre, et le groupe s'organise comme il l'entend. Aucune répartition n'est imposée, et aucune n'est attendue a priori ;
- la soutenance est conduite par les trois membres, et chacun doit être capable d'expliquer ce que les autres ont produit. Le formateur peut interroger n'importe quel membre sur n'importe quelle partie du projet ;
- l'absence d'un membre à la soutenance entraîne sa note de zéro, et le projet est alors évalué sur les deux seuls membres présents.

La liberté de répartition ne change rien à l'exigence de compréhension : c'est elle qui reste le juge de paix.

## 2. Spécifications techniques

### 2.1 Le noyau

Le framework démarre autour d'un objet kernel qui concentre le cycle de vie de l'application : validation de la configuration, ouverture de la base, enregistrement des routes, démarrage du serveur, arrêt propre.

Un second objet, un registre de routes, permet de déclarer les routes sans avoir àmanipuler d'instance. Son usage doit rester aussi simple que l'appel d'une fonction, et le style de programmation doit rappeler celui des frameworks que vous connaissez.

L'ergonomie attendue est celle de Laravel : un objet kernel exporté une seule fois depuis un fichier de démarrage, une déclaration de route qui s'enchaîne pour accepter un nom, et des groupes de routes partageant un préfixe, des middlewares et un préfixe de nom.

### 2.2 La configuration

Le framework doit être configurable, et sa configuration doit être regroupée dans un module unique, importable, et transmis au kernel.

La configuration couvre au minimum :

- l'adresse et le port d'écoute ;
- la chaîne de connexion à la base de données ;
- le secret de signature des jetons, et la durée de vie de ces jetons ;
- le coût de hachage des mots de passe ;
- les origines CORS autorisées, et si le CORS est actif ;
- le répertoire de stockage des fichiers téléversés, la taille maximale acceptée, et les types de fichiers autorisés ;
- les en-têtes de sécurité ajoutés automatiquement à chaque réponse ;
- la limite de débit par défaut, exprimée en nombre de requêtes et en fenêtre de temps ;
- la version de l'API par défaut.

Toute valeur dépendante de l'environnement est lue à un seul endroit, au niveau du module de configuration, et nulle part ailleurs.

Le kernel valide sa configuration au démarrage et refuse de démarrer si une valeur requise est absente ou incohérente, avec un message d'erreur explicite nommant la valeur fautive. Une valeur par défaut en dur pour un secret est interdite : un secret de signature livré en dur dans le code est un secret en dur.

### 2.3 Les routes

Une route associe une méthode HTTP et un chemin à un contrôleur. Vous devez permettre d'en créer autant que nécessaire.

#### Paramètres de chemin

Une route est statique lorsque son chemin ne contient que des littéraux, et dynamique lorsqu'une partie du chemin est un paramètre. Les paramètres s'écrivent entre accolades, et non avec deux-points : une route vers `/users/{userId}/articles/{articleId}` est un seul segment dynamique par accolade, et les paramètres sont transmis au contrôleur.

Les formes suivantes doivent être gérées :

- un paramètre seul sur un segment, qui ne peut pas être vide ;
- plusieurs paramètres sur des segments différents ;
- un paramètre suivi d'une extension fixe, par exemple `{nom}.json` ;
- une fin de chemin entière, retenue par un seul paramètre et pouvant contenir des séparateurs, pour le service de fichiers ;
- des littéraux, comparés exactement.

Une route statique l'emporte toujours sur une route dynamique, même si la route dynamique a été déclarée avant. Le framework compare les routes statiques avant les routes dynamiques, et n'interrompt dès que le motif correspond : le coût de la résolution ne doit pas croître avec le nombre de routes déclarées.

Le framework doit renvoyer une erreur 404 normalisée si aucune route ne correspond au chemin, et une erreur 405 si le chemin correspond mais pas la méthode — en indiquant dans l'en-tête `Allow` les méthodes autorisées.

#### Paramètres de requête

Une route peut recevoir des paramètres de requête, par exemple une recherche par courriel, ou une recherche par courriel et par nom. Le framework met à disposition un objet de paramètres de requête, comparable à une collection clé/valeur, et il doit être exploité par le contrôleur sans analyse manuelle de la chaîne de requête.

#### Contrôleur

Une route doitPointer vers un contrôleur. Le contrôleur est la seule façon pour qu'une requête puisse être traitée : le framework n'expose aucune voie de traitement parallèle.

Un contrôleur reçoit un contexte, depuis lequel il accède à tout ce dont il a besoin, et renvoie une réponse. Le contexte est décomposé à l'usage, afin que chaque contrôleur ne manipule que ce qu'il utilise réellement.

Le framework prend en charge la construction de la réponse : code de statut, en-têtes, et corps. La réponse est au format JSON par défaut et uniquement par défaut, mais le framework doit rester ouvert à d'autres formats sans que vous ayez à les développer. Un contrôleur doit pouvoir demander une réponse XML, HTML, texte brut, ou un flux d'événements, et le framework doit savoir le faire — que ce soit vous qui écriviez le sérialiseur ou non.

Les routes doivent pouvoir être nommées. Une route nommée est un lien réversible : on déclare son nom une fois, et le framework sait générer l'URL correspondante à partir de ce nom et des valeurs de paramètres. Un nom de route doit être unique ; une duplication est une erreur signalée au démarrage, et non un écrasement silencieux.

La génération d'URL doit appliquer le même encodage que la résolution, afin qu'une valeur contenant un séparateur, un point d'interrogation ou un espace reste contenue dans un seul segment. Un nom de route inconnu, ou un paramètre manquant, doit produire une erreur explicite nommant la route et le paramètre.

#### Groupes de routes

Les routes doivent pouvoir être regroupées. Un groupe définit un préfixe de chemin, une liste de middlewares, et un préfixe de nom. Les groupes s'imbriquent, les préfixes se concaténent, et les noms calculés sont les noms finaux, utilisables tels quels pour la génération d'URL.

### 2.4 Le versionnement de l'API

Les routes doivent pouvoir être versionnées : une route déclarée en version 1 et une route déclarée en version 2 sont deux routes distinctes, living côte à côte.

Le framework doit permettre de choisir une version par défaut, de sorte qu'une route déclarée vers `/users` est considérée comme `/v1/users` lorsque la version par défaut est `v1`.

Le versionnement n'est pas un simple préfixe cosmétique : c'est ce qui permet de faire évoluer une API sans casser ses clients. Le framework doit donc exposer la version de la route qui a été résolue, et l'URL générée doit inclure la version.

La démonstration attendue est une même ressource exposée en deux versions avec des formes différentes : par exemple une version réduite qui renvoie une liste d'objets, et une version détaillée qui renvoie les mêmes objets accompagnés de relations et de champs calculés. C'est la manière la plus simple de montrer que le versionnement est réellement supporté, et non simulé.

### 2.5 Les middlewares

Un middleware intercepte une requête, peut en traiter le contenu, puis la transmet au middleware suivant, ou au contrôleur.

Un middleware reçoit le même contexte qu'un contrôleur, et une fonction de poursuite. La fonction de poursuite n'est pas un simple retour : elle exécute le reste de la chaîne, et le contrôle revient ensuite au middleware appelant, qui peut donc agir après le traitement de la requête. Ce fonctionnement en oignon doit être démontré par un test, et non par un commentaire.

L'ordre d'exécution est exigé et doit être vérifié par un test :

1. les middlewares globaux, dans leur ordre d'enregistrement ;
2. les middlewares des groupes, du groupe le plus externe au plus interne ;
3. les middlewares propres à la route.

Une route peut recevoir zéro, un ou plusieurs middlewares.

Les exigences de robustesse suivantes sont imposées :

- une exception levée après la poursuite est rattrapée par le même gestionnaire, et non perdue ;
- un middleware peut interrompre la chaîne et produire une réponse, sans lever d'exception et sans poursuivre le traitement ;
- une réponse n'est envoyée qu'une seule fois : un middleware qui écrit une réponse puis poursuit la chaîne ne provoque pas d'erreur d'en-têtes déjà envoyés ;
- les erreurs survenues dans un gestionnaire asynchrone sont toujours capturées, sans fuite de promesse.

Le framework fournit un registre de routes statique, qui doit pouvoir être vidé. Cette opération est indispensable aux tests : le registre étant global, son absence rendrait chaque test dépendant des précédents.

#### Middlewares obligatoires

Le framework doit au minimum fournir les middlewares suivants, tous configurables depuis le fichier de configuration.

- **Limitation de débit**, qui encadre l'utilisation abusive de l'API en nombre de requêtes et en temps. Elle s'applique par adresse IP, et répond avec un statut 429 accompagné d'un en-tête indiquant quand réessayer. L'implémentation attendue est une fenêtre glissante, gérée par des événements d'expiration, et non par une minuterie qui réveille l'ensemble du processus à intervalles fixes. Une minuterie non nettoyée est refusée.
- **Journalisation**, qui affiche les informations de la requête : durée de traitement, adresse IP, URL, agent utilisateur, statut de la réponse, et nom de la route résolue.
- **Compression**, qui compresse les réponses avec l'algorithme de votre choix parmi `deflate`, `gzip` et `brotli`. La compression est négociée avec l'en-tête d'acceptation d'encodage envoyé par le client, s'applique au-dessus d'une taille minimale afin de ne pas comprimer les réponses triviales, et positionne l'en-tête de variation qui indique que la réponse dépend de cet en-tête.

Le framework fournit également, si vous le jugez utile : lecture et analyse du corps de requête, en-têtes de sécurité, gestion CORS et réponses de pré-vérification, et gestion centralisée des erreurs.

### 2.6 La validation

Vous devez écrire votre propre bibliothèque de validation de données. Elle permet de convertir le corps d'une requête, reçu comme un type inconnu, vers le type final attendu par le contrôleur.

Le principe est que le type final est conçu à l'avance, et la validation vérifie que la donnée reçue correspond à ce type. Le type de sortie du validateur est le type d'entrée du contrôleur : il n'y a pas de conversion manuelle, et pas de risque que le contrôleur reçoive autre chose que ce qui était prévu.

En cas de validation incorrecte, le framework renvoie un statut 422, avec le détail des erreurs champ par champ, dans un format d'erreur unique pour toute l'application.

Le nettoyage fait partie du contrat : après validation, l'objet renvoyé ne contient que les clés déclarées dans le schéma. C'est ce qui empêche un client d'injecter un champ non prévu, par exemple un rôle ou un identifiant.

Le validateur prend en charge au minimum les chaînes, avec longueur minimale et maximale, et expression régulière ; les entiers et les décimaux, avec bornes et signe ; les booléens ; les listes de valeurs autorisées ; les tableaux, avec le schéma d'un élément ; et les objets imbriqués, avec des champs obligatoires ou facultatifs et des valeurs par défaut.

### 2.7 Le Query Builder

Vous devez écrire votre propre Query Builder, qui permet d'interagir rapidement avec une base de données PostgreSQL au travers du module `pg`.

Le Query Builder est une pièce du framework, indépendamment réutilisable. Il doit permettre de construire une requête par assemblage d'éléments — sélection des colonnes, conditions, jointures, tri, pagination, agrégation — puis de l'exécuter.

Deux exigences de sécurité sont non négociables :

- aucune valeur n'est concaténée dans la chaîne SQL. Toute valeur fournie par un client passe par un paramètre lié, y compris dans un nom de colonne ou dans un critère de tri, qui ne sont jamais acceptés tels quels ;
- l'API ne permet pas de construire une requête brute à partir d'une chaîne fournie par l'appelant. Le constructeur assemble, il n'interprète pas.

Le Query Builder prend en charge les opérations de lecture et d'écriture, les jointures internes et externes, les agrégations avec regroupement, les transactions, et la conversion des résultats en objets typés. La gestion des connexions est de sa responsabilité, et il ne connaît ni la requête HTTP, ni le contrôleur, ni le format de la réponse.

### 2.8 L'upload et le service de fichiers

Le framework doit autoriser le téléversement de fichiers et savoir les rendre à nouveau.

Il doit gérer le répertoire de stockage, la taille maximale acceptée, les types de fichiers autorisés, et le nom de fichier généré sur le disque. Le nom fourni par le client ne doit jamais être réutilisé tel quel : il faut le générer, car un nom de fichier contenant un séparateur de chemin permettrait d'écrire en dehors du répertoire de stockage.

Un fichier téléversé est associé à une entité métier, et est rendu au client par une route de votre framework. Le service de fichiers doit servir de grands fichiers en streaming, sans jamais les charger entièrement en mémoire, et doit refuser de sortir du répertoire de stockage.

### 2.9 La sécurité

Le framework est destiné à être exposé publiquement. Les exigences suivantes sont imposées.

- **Authentification par jeton**, signé et vérifié, contenant au minimum l'identifiant de l'utilisateur et son rôle. Le jeton est vérifié à chaque requête, expiration comprise. Décoder un jeton sans vérifier sa signature n'est pas une vérification.
- **Hachage des mots de passe**, avec un coût explicite et un sel par utilisateur. Un mot de passe n'est jamais stocké, journalisé, ni renvoyé en clair.
- **Distinction 401 et 403** : 401 quand le jeton est absent, expiré ou invalide ; 403 quand il est valide mais que le rôle ne suffit pas.
- **Statut 404 pour une ressource inexistante**, et non 403, afin de ne pas révéler l'existence d'une ressource à un utilisateur non autorisé.
- **En-têtes de sécurité** sur toutes les réponses, configurables.
- **CORS configurable**, avec refus explicite des origines non autorisées et réponse correcte à la requête de pré-vérification.
- **Limitation de la taille du corps de requête.**
- **Validation de toute entrée** avant qu'elle n'atteigne la base.
- **Aucune fuite d'information** : en production, une erreur interne renvoie un message générique, jamais la pile d'appels ni le message du pilote de base de données.
- **Secrets par variables d'environnement uniquement**, et un fichier d'exclusion qui le prouve.

### 2.10 Les tests

Le framework doit être couvert à 100 % par des tests, et les tests utilisent `vitest`.

Le code métier n'est pas testé : seuls les tests du framework sont exigés.

La couverture de 100 % est une exigence bloquante, pas un indicateur à consulter. Le seuil de couverture doit être configuré de sorte que la commande de test échoue si la couverture descend sous 100 %. Un projet dont les tests passent mais dont la commande de test n'échoue jamais en cas de régression n'est pas conforme.

Le seuil de 100 % oblige à écrire des tests qui couvrent également les chemins d'erreur, et pas seulement le cas nominal. Les cas à couvrir include au minimum la compilation des motifs de route et leurs cas limites, la priorité de la route statique sur la route dynamique, la résolution des versions, la génération d'URL à partir d'un nom de route et ses cas d'erreur, l'ordre d'exécution des middlewares, la capture d'exception levée après la poursuite, l'envoi d'une unique réponse, les validateurs et leurs limites, le Query Builder et l'injection de valeurs, le téléversement et le refus d'un chemin forgé, et les middlewares obligatoires.

Chaque test est isolé : aucun test ne dépend d'un test exécuté avant lui, ni d'un serveur déjà démarré. L'état global — configuration, registre de routes, base de données, répertoire de fichiers — doit être remis à zéro entre les tests.

### 2.11 Le build et les outils

Le TypeScript est obligatoire, et aucun fichier JavaScript n'est accepté dans les sources.

Le projet est un monorepo npm. Les paquets s'appellent en interne les uns les autres, ce qui signifie qu'une modification du framework doit être visible immédiatement par l'application, sans étape de publication.

Le build de production est réalisé avec `rolldown`, qui produit un exécutable dans un répertoire de sortie. Le conteneur de production exécute cette sortie, et ne contient pas les sources TypeScript.

Le typage est vérifié séparément, par le compilateur de TypeScript en mode analyse sans émission. Cette vérification est une étape obligatoire du pipeline, distincte du build : un projet dont le build réussit mais dont la vérification de types échoue est non conforme. Un bundler ne vérifie pas les types.

L'exécution du TypeScript en développement se fait avec `tsx`, qui lance un fichier TypeScript sans étape de build, et qui surveille les fichiers importés pour relancer le programme à chaque modification.

Les règles de typage à tenir :

- le mode strict est activé, sans exception ni désactivation partielle. Une directive de suppression d'erreur est comptée comme un contournement, et autorisée au maximum une fois, avec justification écrite dans le README ;
- les types exposés par le framework sont utilisables par un tiers sans conversion forcée, et sans obligation de déclarer un type large ;
- les données provenant de l'extérieur — corps de requête, résultat de base, fichier de configuration — sont typées comme inconnues, et vérifiées avant usage. Un type large ne sert qu'à désactiver le système ;
- les erreurs sont typées, jamais captérées puis utilisées sans vérification.

### 2.12 Le déploiement

L'application doit être déployée et accessible en ligne pendant toute la durée de la soutenance, et le rester pendant un mois après la soutenance.

Le déploiement se fait avec Docker et Docker Compose. Il doit comprendre au minimum l'API, la base de données PostgreSQL, et la persistance des données dans un volume.

Les exigences sont :

- l'API est servie en HTTPS, sur un nom de domaine, et non sur une adresse IP de port ;
- la base de données n'est pas exposée publiquement, et le mot de passe de connexion n'est pas celui par défaut ;
- les données persistent d'un redémarrage à l'autre, dans un volume nommé ;
- un contrôle de santé vérifie que l'API répond, et le déploiement échoue si la santé est mauvaise au démarrage ;
- le secret de signature des jetons est fourni par variable d'environnement, et n'apparaît nulle part dans le dépôt ;
- l'API tourne dans un conteneur non-root ;
- l'arrêt du conteneur est gracieux : les requêtes en cours se terminent, la base est fermée, le processus se termine proprement.

**Disponibilité pendant un mois.** C'est une contrainte de gestion, pas une contrainte technique : prévoyez le coût de l'hébergement, et vérifiez que l'application redémarre correctement après un redémarrage de la machine. Un déploiement qui fonctionne le jour de la soutenance et tombe le lendemain est non conforme.

## 3. Spécifications métier

> **Pourquoi un sujet métier imposé.** Le framework est évalué séparément, par ses tests et sa conception. L'application métier sert à le mettre en situation réelle : elle doit utiliser le routage dynamique, le versionnement, les groupes, les middlewares, la validation, le Query Builder, le téléversement et l'authentification. Une application qui n'en utiliserait qu'une partie ne permettrait pas de juger le framework.

**Thème retenu : un carnet de voyage partagé.** Chaque utilisateur tient un carnet, composé d'étapes datées et illustrées, que d'autres utilisateurs peuvent commenter. Les cartes d'un carnet sont privées ou publiques, un carnet pouvant être ouvert à la lecture et aux commentaires.

Ce thème a été choisi parce qu'il force à utiliser tout le framework : des entités avec des relations, des routes imbriquées à plusieurs niveaux, des images, des filtres, une recherche, et des événements en temps réel.

### 3.1 Fonctionnalité 1 — Comptes utilisateurs et authentification

Entité `users` : identifiant, courriel (unique), mot de passe haché, nom affiché, rôle, chemin de l'avatar, dates de création et de modification.

Opérations attendues :

- **inscription** — création d'un compte à partir d'un courriel et d'un mot de passe. Le mot de passe est haché avant tout enregistrement. Le courriel est unique : une inscription avec un courriel déjà pris renvoie un conflit, et l'erreur ne révèle pas si le compte existe déjà.
- **connexion** — échange d'un couple courriel / mot de passe contre un jeton signé, valable une durée limitée. Un mot de passe erroné et un compte inexistant produisent la même réponse, afin de ne pas permettre l'énumération des comptes.
- **profil courant** — consultation du compte associé au jeton, avec son nom, son rôle et l'URL de son avatar.
- **mise à jour du profil** — changement du nom affiché et téléversement d'un avatar.
- **déconnexion** — le client abandonne le jeton. L'expiration reste le mécanisme de sécurité ; aucune liste de révocation n'est exigée.

Points de framework mis en œuvre : authentification par jeton, hachage des mots de passe, validation du corps de requête, téléversement de fichier, contrôle d'accès par rôle, et statut 401 contre statut 403.

### 3.2 Fonctionnalité 2 — Carnets, étapes et commentaires

Entités :

- `journeys` : identifiant, auteur, titre, résumé, chemin de l'image de couverture, visibilité, dates de création et de modification ;
- `steps` : identifiant, carnet, titre, description, chemin de la photo, position dans le carnet, date ;
- `comments` : identifiant, carnet, auteur, contenu, date de création.

Opérations attendues sur les carnets :

- **liste des carnets** — filtres par auteur, par visibilité, et recherche plein texte sur le titre et le résumé ; tri par date de création, par nombre d'étapes ou par nombre de commentaires ; pagination par taille et par décalage. Le nombre total de résultats correspondants est renvoyé avec la page, afin qu'un client puisse afficher une pagination.
- **création d'un carnet** — titre, résumé, visibilité, et image de couverture téléversée. Le carnet appartient à l'utilisateur authentifié ; l'auteur n'est jamais lu depuis le corps de la requête.
- **consultation d'un carnet** — carnet, ses étapes triées par position, son auteur, et le nombre de commentaires.
- **mise à jour d'un carnet** — seule la propriétaire peut modifier ou supprimer son carnet. Un autre utilisateur reçoit un accès refusé, et non une information sur l'existence du carnet.
- **ajout d'une étape** — à un carnet dont on est la propriétaire, avec une photo et une position.
- **déplacement d'une étape** — réordonnancement des étapes d'un carnet, par une position fournie.
- **commentaire** — sur un carnet accessible en lecture. Un commentaire contient du texte brut, et il est échappé à l'affichage.
- **liste des commentaires** — d'un carnet, paginée, du plus ancien au plus récent.

Points de framework mis en œuvre : routes dynamiques à plusieurs niveaux, routes imbriquées, groupes de routes par version et par niveau d'accès, paramètres de requête, validation, Query Builder avec jointures et pagination, téléversement, et contrôle d'accès.

### 3.3 Versionnement appliqué au métier

Le versionnement n'est pas un exercice de style : il doit être démontré sur la ressource principale.

- **Version 1** — la liste des carnets renvoie une forme réduite : identifiant, titre, résumé, date de création, et nombre d'étapes. C'est la forme économe, destinée à l'affichage d'une liste.
- **Version 2** — la même liste renvoie la forme détaillée : les champs de la version 1, plus l'auteur, l'image de couverture, les tags, et les dates de modification. Le coût de la requête est plus élevé, et c'est assumé.

Le détail d'un carnet, lui, existe dans les deux versions, mais la version 2 ajoute les commentaires et les étapes résolues en un seul aller-retour.

Les deux versions vivent en même temps, et un client de la version 1 n'est pas affecté par l'introduction de la version 2. Le comportement par défaut fait qu'une route déclarée sans version est servie en version 1.

### 3.4 Règles transverses

- Toute écriture passe par la validation. Aucune donnée du client n'atteint la base sans avoir été validée et nettoyée.
- Aucun identifiant d'auteur ni de propriétaire n'est accepté depuis le corps de la requête. L'auteur est déduit du jeton.
- Toutes les listes sont paginées, avec une taille maximale par page. Une taille fournie par le client au-delà du maximum est ramenée au maximum, et non rejetée.
- Les suppressions sont logiques lorsque l'historique a un sens — un commentaire supprimé reste attaché à son carnet, sans apparaître dans les listes.
- Le format d'erreur est unique pour toute l'API : même structure, même champ de code, même champ de détails, y compris pour les erreurs produites par le routeur et par les middlewares.
- Les temps de réponse sont mesurables : les endpoints doivent exposer une route d'état et une route de métriques, afin que la démonstration puisse montrer l'effet de la compression et de la limitation de débit.

## 4. Bonus

> Ces quatre bonus ne commenceront qu'une fois l'ensemble des fonctionnalités livré et fonctionnel. Ils ne remplacent rien, et ne sont pas compensés par une approximation sur le socle.

### 4.1 Server-Sent Events

Pouvoir écrire un contrôleur qui répond au format Server-Sent Events plutôt qu'à une réponse HTTP unique. Le format de réponse doit être ouvert au point où le contrôleur choisit son format, sans que le contrôleur n'ait à écrire les en-têtes d'un flux lui-même.

Scénario attendu : le flux d'activité d'un carnet — nouvelle étape, nouveau commentaire — observé en direct par les lecteurs du carnet.

### 4.2 WebSocket

Pouvoir écrire un contrôleur qui répond sur le protocole WebSocket plutôt qu'en HTTP. Les mises à niveau de protocole et la gestion des trames sont fournies par la plateforme, mais l'intégration au framework, la gestion des rooms, la diffusion et la fermeture propre relèvent de votre implémentation.

Scénario attendu : discussion en direct entre la propriétaire d'un carnet et ses lecteurs, ou présence des lecteurs sur un carnet.

### 4.3 Programmation fonctionnelle

Plutôt qu'un style impératif ou orienté objet, un style purement fonctionnel pour l'ensemble du framework. Seul le noyau a le droit d'avoir des effets de bord — démarrer le serveur, écrire sur la base, lire un fichier. Tout le reste se compose en fonctions pures, avec immutabilité dans le code, transparence référentielle — une fonction donne toujours le même résultat pour les mêmes entrées, et ne dépend que de ses arguments — et composition de petites fonctions en fonctions plus grandes.

Cela signifie notamment : pas de variable d'état mutable, pas d'effet de bord caché dans une fonction censée être pure, et des types qui rendent impossible une mutation accidentelle.

### 4.4 Interface de commande

Utiliser `node:readline` pour piloter le serveur HTTP du framework depuis un terminal : démarrer, arrêter, suspendre, changer le port d'écoute, et changer l'adresse d'écoute. Les commandes en cours d'exécution et leur résultat sont affichés en direct.

## 5. Contraintes

### 5.1 TypeScript

L'utilisation de TypeScript est obligatoire. Aucun fichier JavaScript dans les sources. Le mode strict est actif, et le framework expose des types utilisables par un tiers sans conversion forcée.

### 5.2 Dépendances autorisées

La liste ci-dessous est limitative. Toute autre dépendance rend le projet non conforme.

**Développement et outillage**

- `typescript`
- `@types/node`
- `rolldown`
- `vitest`
- `tsx`

**Production**

- `pg`
- `@types/pg`
- `bcryptjs`
- `jsonwebtoken`
- `@types/jsonwebtoken`

> Deux précisions ajoutées par le formateur. `pg` ne fournit pas ses propres types : `@types/pg` est donc nécessaire. Et `tsx` figure dans la liste, puisque c'est l'outil retenu pour exécuter le TypeScript en développement. `@types/bcryptjs` reste dans la liste ; notez que les versions récentes de `bcryptjs` fournissent déjà leurs types, ce qui rend cette dépendance inutile — elle est laissée par endroits.

### 5.3 L'usage d'une intelligence artificielle

L'usage d'une intelligence artificielle — pour comprendre une notion, pour explorer une piste, pour rédiger ou corriger du code — est toléré. Vous n'avez pas à vous en justifier, et aucune déduction n'est faite sur son utilisation.

Deux conditions s'imposent néanmoins, et elles sont vérifiées en soutenance :

- Tout le code livré doit être compris par l'ensemble des membres du groupe. Un code que son auteur ne comprend pas n'est pas un livrable : c'est une dette transmise à la personne qui maintiendra le framework.
- Vous devez être en mesure d'expliquer et de défendre vos choix lors de la soutenance, y compris sur le code qu'une intelligence artificielle a produit. Une explication qui reproduit la documentation sans comprendre le mécanisme ne vaut pas une explication.

La deuxième condition est la sanction de la première. Si un membre du groupe ne peut pas expliquer une partie du code qui lui est attribuée, le malus correspondant s'applique.

### 5.4 Ce qui est interdit

- toute dépendance non listée en § 5.2 ;
- un framework tiers, un ORM, un validateur tiers, un logger tiers, un bundler autre que `rolldown`, un exécuteur de tests autre que `vitest` ;
- un conteneur d'injection de dépendances. Les dépendances s'obtiennent par import et par les options des routes, jamais par une résolution automatique ;
- un serveur de base de données autre que PostgreSQL ;
- du code JavaScript dans les sources ;
- committer `node_modules`, la sortie de build, la base de données, les fichiers téléversés, ou les secrets.

## 6. Critères d'évaluation

### Fonctionnalités — 15 points

#### Technique — 10 points

| Critère | Points | Ce qui est attendu |
| --- | --- | --- |
| Noyau, configuration et registre de routes | 2 | kernel, configuration validée au démarrage, registre statique, groupes imbriqués, routes nommées, génération d'URL, vidage du registre |
| Routage et versionnement | 2 | motifs dynamiques et leurs cas limites, priorité de la route statique, 404, 405 et `Allow`, versions coexistantes et version par défaut |
| Middlewares | 2 | oignon démontré par un test, ordre global / groupe / route, capture d'exception, réponse unique, les trois middlewares obligatoires conformes |
| Contrôleurs, validation et formats de réponse | 1 | JSON par défaut, ouverture à d'autres formats sans les développer, validateur maison, 422 détaillé, format d'erreur unique |
| Query Builder et accès aux données | 1 | valeurs toujours liées, jointures, agrégations, pagination, transactions, aucune fuite entre la couche requête et la couche SQL |
| Sécurité, authentification et fichiers | 1 | jeton vérifié, hachage, 401 contre 403, en-têtes, CORS, téléversement sûr, secrets par environnement |
| Tests et couverture | 0,5 | 100 % de couverture effective, seuil bloquant, tests isolés, chemins d'erreur couverts |
| Déploiement et documentation | 0,5 | HTTPS sur un nom de domaine, base non exposée, volume persistant, santé au démarrage, arrêt gracieux, disponibilité d'un mois, README vérifié |
| **Sous-total technique** | **10** | |

#### Métier — 5 points

| Critère | Points | Ce qui est attendu |
| --- | --- | --- |
| Fonctionnalité 1 — comptes et authentification | 2 | inscription, connexion, profil courant, mise à jour du profil, avatar, rôles, réponses identiques pour compte inexistant et mot de passe erroné |
| Fonctionnalité 2 — carnets, étapes et commentaires | 2 | liste filtrée et paginée, création, consultation, mise à jour par la seule propriétaire, étapes réordonnables, commentaires échappés |
| Versionnement métier et règles transverses | 1 | les deux versions du métier cohabitent, filtres, pagination bornée, format d'erreur unique, route d'état et route de métriques |
| **Sous-total métier** | **5** | |

### Bonus — 5 points

Les bonus ne sont évalués que si l'intégralité des fonctionnalités est livrée et fonctionnelle. Un bonus approximatif ne rapporte aucun point, et aucun bonus ne compense une fonctionnalité manquante.

| Bonus | Points | Ce qui est attendu |
| --- | --- | --- |
| Server-Sent Events | 1,5 | contrôleur répondant au format flux, negotié par le framework ; flux d'activité d'un carnet observé en direct |
| WebSocket | 1,5 | contrôleur répondant sur le protocole WebSocket ; intégration, rooms, diffusion et fermeture propre |
| Programmation fonctionnelle | 1 | effets de bord cantonnés au noyau, fonctions pures, immuabilité, transparence référentielle, composition |
| Interface de commande | 1 | pilotage du serveur par `node:readline` : démarrer, arrêter, suspendre, changer le port et l'adresse |
| **Sous-total bonus** | **5** | |

### Total

| | Points |
| --- | --- |
| Fonctionnalités techniques | 10 |
| Fonctionnalités métier | 5 |
| Bonus | 5 |
| **Total** | **20** |

La soutenance est obligatoire et orale, conduite par les trois membres du groupe, mais elle ne comporte pas de points : elle sert à vérifier que le travail est réellement compris. Une présentation où un seul membre parle pour les trois ne vaut pas soutenance.

### Malus

| Situation | Malus |
| --- | --- |
| Une dépendance hors de la liste de la § 5.2 | −3, projet non conforme |
| Le code n'est pas compris par l'ensemble des membres du groupe | −3 |
| Un conteneur d'injection de dépendances | −2 |
| Un bundler, un ORM, un validateur ou un exécuteur de tests non listé | −2 |
| La commande de test n'échoue jamais en cas de régression de couverture | −3 |
| Un secret en dur dans le code versionné | −3 par secret |
| Le conteneur tourne en `root` | −1 |
| L'image de production contient les sources TypeScript | −1 |
| `node_modules`, la sortie de build ou la base sont versionnés | −0,5 |
