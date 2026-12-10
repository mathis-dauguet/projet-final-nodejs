# Le jeton JWT, 401 contre 403, et le hachage bcrypt

| Auteur | Date | Catégorie |
| --- | --- | --- |
| Adrien | 2026-12-08 | Framework |

**En bref** : un JWT est un jeton **signé, pas chiffré** : tout le monde peut le lire, mais personne ne peut le modifier sans le secret du serveur. Le serveur le vérifie à chaque requête : 401 s'il est absent, expiré ou invalide, 403 s'il est valide mais que le rôle ne suffit pas. Les mots de passe, eux, ne sont jamais stockés : on garde un hachage bcrypt, lent exprès et salé.

## Explication

### Ce qu'il y a dans un JWT

Un JWT, ce sont trois morceaux en base64url séparés par des points : `en-tête.contenu.signature`.

```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoidXNlciIsInN1YiI6IjQyIiwiaWF0IjoxNzY1MjAwMDAwLCJleHAiOjE3NjUyMDM2MDB9.<signature>
```

| Morceau | Une fois décodé | Rôle |
| --- | --- | --- |
| En-tête | `{ "alg": "HS256", "typ": "JWT" }` | l'algorithme de signature |
| Contenu | `{ "sub": "42", "role": "user", "iat": 1765200000, "exp": 1765203600 }` | qui (`sub`), son rôle, émis à (`iat`), expire à (`exp`) |
| Signature | HMAC-SHA256 de `en-tête.contenu` avec `JWT_SECRET` | la preuve que le serveur l'a créé |

Le base64url **n'est pas un chiffrement** : n'importe qui peut décoder le contenu (essayez sur jwt.io). On n'y met donc **jamais de secret** : ni mot de passe, ni courriel. En revanche, si un client remplace `"role": "user"` par `"role": "admin"`, la signature ne correspond plus, et seul le serveur, qui connaît le secret, peut en calculer une nouvelle.

### Vérifier, ce n'est pas décoder

`jwt.decode()` lit le contenu **sans vérifier la signature** : c'est l'erreur que le sujet interdit (§ 2.9). `verifyToken` utilise `jwt.verify()`, qui contrôle la signature et l'expiration, puis revérifie le contenu avec notre validateur.

### Les attaques bloquées

- **Contenu modifié** (`role` passé à `admin`) : la signature ne correspond plus → 401 `TOKEN_INVALID`.
- **`alg: none`** : un jeton forgé annonce « pas de signature », et une bibliothèque mal réglée l'accepte. Nous **imposons HS256** à la vérification (`algorithms: ['HS256']`), donc ce jeton est refusé.
- **Autre algorithme** : même signé avec le bon secret, un jeton HS512 est refusé, pour la même raison.
- **Jeton expiré** : `exp` est dépassé → 401 `TOKEN_EXPIRED`.

### 401 ou 403

| Statut | Nom officiel | Veut dire | Chez nous |
| --- | --- | --- | --- |
| 401 | Unauthorized | « je ne sais pas qui tu es » | jeton absent (`UNAUTHENTICATED`), expiré (`TOKEN_EXPIRED`) ou invalide (`TOKEN_INVALID`) |
| 403 | Forbidden | « je sais qui tu es, mais tu n'as pas le droit » | jeton valide, rôle insuffisant (`FORBIDDEN`) |

Le nom « Unauthorized » est trompeur : la 401 parle d'**authentification** (qui es-tu ?), la 403 d'**autorisation** (as-tu le droit ?). Une 401 porte l'en-tête `WWW-Authenticate: Bearer`, qui dit au client comment s'authentifier.

Dans le framework, `authenticate` produit les 401 et `requireRole` les 403. `requireRole` placé sans `authenticate` devant renvoie une 401 : sans utilisateur connu, la question du rôle ne se pose pas encore.

Attention : pour une **ressource** (un carnet privé d'un autre utilisateur), le sujet demande une **404**, pas une 403, pour ne pas révéler qu'elle existe (§ 2.9).

### Pas de déconnexion côté serveur

Le serveur ne garde aucune liste de jetons : il vérifie seulement la signature et la date. Conséquences :
- la déconnexion, c'est le client qui oublie son jeton ; un jeton volé reste valable jusqu'à son expiration, d'où une durée courte (`JWT_EXPIRES_IN`, 1 heure par défaut) ;
- un changement de rôle en base ne s'applique qu'au **prochain** jeton.

Le sujet l'accepte : « L'expiration reste le mécanisme de sécurité ; aucune liste de révocation n'est exigée » (§ 3.1).

### Le hachage des mots de passe avec bcrypt

On ne stocke jamais un mot de passe, ni chiffré (on pourrait le déchiffrer), ni en clair. On stocke un **hachage** : une empreinte calculée dans un seul sens. À la connexion, on hache le mot de passe reçu et on compare.

Un hachage rapide (SHA-256) ne suffit pas : un attaquant qui vole la base essaierait des milliards de mots de passe par seconde. bcrypt ajoute deux protections :

- **un sel** : une valeur aléatoire, différente pour chaque hachage. Deux utilisateurs avec le même mot de passe ont deux hachages différents, et les tables de hachages précalculées ne servent à rien ;
- **un coût** : bcrypt répète son calcul 2^coût fois. Avec un coût de 12, un hachage prend environ 0,2 seconde avec `bcryptjs` (mesuré : 199 à 240 ms sur nos machines, sur plusieurs essais) : acceptable pour une connexion, énorme pour qui en teste des milliards. Chaque point de coût en plus double ce temps.

Le sel et le coût sont **écrits dans le hachage** lui-même, ce qui explique que `verifyPassword` n'ait besoin que du mot de passe et du hachage :

```
$2b$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW
 │   │  └ sel (22 caractères) puis hachage (31 caractères)
 │   └ coût : 12, soit 2^12 = 4096 tours
 └ version de bcrypt
```

Deux pièges, réglés dans notre code ou documentés :
- `bcryptjs` ramène **en silence** un coût hors de 4 à 31 dans ces bornes. `hashPassword` le refuse, pour que le coût soit toujours celui demandé ;
- bcrypt ne lit que les **72 premiers octets** d'un mot de passe. La validation de l'inscription doit borner sa longueur.

## Dans notre projet

- Le jeton : [`jwt.ts`](../../packages/framework/src/security/jwt.ts) (`signToken`, `verifyToken`).
- Les mots de passe : [`password.ts`](../../packages/framework/src/security/password.ts) (`hashPassword`, `verifyPassword`).
- Les middlewares : [`auth.ts`](../../packages/framework/src/security/auth.ts) (`authenticate`, `requireRole`, `currentUser`, `findCurrentUser`).
- Les tests des attaques : [`security-jwt.test.ts`](../../packages/framework/tests/security-jwt.test.ts), et 401 contre 403 dans le pipeline : [`security-auth.test.ts`](../../packages/framework/tests/security-auth.test.ts).
- Le mode d'emploi : section « Authentification » de [`framework.md`](../framework.md#authentification).
- Les réglages : `JWT_SECRET` (32 caractères minimum), `JWT_EXPIRES_IN` et `BCRYPT_COST` dans `.env`.
- Le sujet : [§ 2.9](../sujet.md) (sécurité) et [§ 3.1](../sujet.md) (comptes).

## Questions possibles en soutenance

**Un JWT est-il chiffré ? Qu'est-ce qui empêche un client de se donner le rôle admin ?**
Non, il est seulement encodé en base64url : tout le monde peut lire son contenu. Mais il est signé avec `JWT_SECRET`, que seul le serveur connaît. Si le client modifie le contenu, la signature ne correspond plus et le serveur refuse le jeton (401).

**Quelle est la différence entre décoder et vérifier un jeton ?**
Décoder lit le contenu sans rien contrôler ; n'importe qui peut fabriquer un contenu. Vérifier recalcule la signature avec le secret et contrôle l'expiration. Le sujet précise que décoder sans vérifier n'est pas une vérification.

**Qu'est-ce que l'attaque `alg: none`, et comment l'empêchez-vous ?**
Un attaquant fabrique un jeton dont l'en-tête annonce « aucune signature ». Une bibliothèque qui fait confiance à l'en-tête l'accepterait. Nous imposons la liste des algorithmes acceptés (`HS256` seul) à la vérification, et un test le prouve.

**Quand renvoyez-vous 401, et quand 403 ?**
401 quand on ne sait pas qui est l'utilisateur : jeton absent, expiré ou invalide. 403 quand le jeton est valide mais que le rôle ne suffit pas. `authenticate` produit les 401, `requireRole` les 403.

**Pourquoi `requireRole` renvoie-t-il 401, et pas 403, quand personne n'est connecté ?**
Parce que sans utilisateur, on ne peut pas juger son rôle : le problème est l'authentification, pas l'autorisation. Le client doit d'abord se connecter.

**Un admin est rétrogradé en base. Pourquoi garde-t-il ses droits un moment ?**
Le rôle est écrit dans le jeton, et le serveur ne relit pas la base à chaque requête. Le jeton reste valable jusqu'à son expiration (`JWT_EXPIRES_IN`), et le prochain jeton aura le nouveau rôle.

**Comment se passe la déconnexion ?**
Le client oublie son jeton. Le serveur ne garde pas de liste de jetons révoqués ; c'est la durée courte du jeton qui limite le risque. Le sujet l'autorise explicitement.

**Pourquoi bcrypt et pas SHA-256 ?**
SHA-256 est conçu pour être rapide : un attaquant qui vole la base testerait des milliards de mots de passe par seconde. bcrypt est lent exprès (le coût), et salé, ce qui rend chaque essai coûteux et les tables précalculées inutiles.

**À quoi sert le sel, et où est-il rangé ?**
À ce que deux mots de passe identiques donnent deux hachages différents. Il est tiré au hasard à chaque hachage et écrit dans le hachage lui-même, avec le coût : on n'a pas de colonne à part pour lui.

**Pourquoi le jeton n'est-il lu que dans l'en-tête `Authorization` ?**
Un jeton dans l'URL finirait dans les journaux du serveur, l'historique du navigateur et l'en-tête `Referer`. L'en-tête `Authorization: Bearer <jeton>` est la forme standard.

## Pour aller plus loin

- [jwt.io : introduction](https://jwt.io/introduction) : la structure d'un JWT, et un outil pour en décoder un.
- [RFC 7519](https://datatracker.ietf.org/doc/html/rfc7519) : la norme des JWT (`sub`, `iat`, `exp`...).
- [RFC 6750](https://datatracker.ietf.org/doc/html/rfc6750) : l'en-tête `Authorization: Bearer` et `WWW-Authenticate`.
- [OWASP : JSON Web Token Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_for_Java_Cheat_Sheet.html) : les attaques connues (`alg: none`, secret faible...), exemples en Java mais valables partout.
- [OWASP : Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) : hachage, sel, coût, et la limite de 72 octets de bcrypt.
- [MDN : 401](https://developer.mozilla.org/fr/docs/Web/HTTP/Status/401) et [MDN : 403](https://developer.mozilla.org/fr/docs/Web/HTTP/Status/403) : les deux statuts.

## Compris par

Chacun coche sa case quand il a lu la fiche et qu'il saurait l'expliquer.

- [ ] Adrien
- [ ] Allan
- [ ] Mathis

## Quiz réussi par

Coché par Claude Code quand le membre obtient 10/10 au quiz de cette fiche (voir [`_quiz.md`](_quiz.md)).

- [ ] Adrien
- [ ] Allan
- [ ] Mathis
