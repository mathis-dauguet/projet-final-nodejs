# Ne rien révéler : énumération de comptes, temps de réponse et limite d'essais

| Auteur | Date | Catégorie |
| --- | --- | --- |
| Adrien | 2026-12-09 | Sécurité |

**En bref** : un attaquant qui peut savoir si un courriel a un compte chez nous peut dresser la liste de nos utilisateurs (« énumération »), puis essayer leurs mots de passe. Pour l'en empêcher, l'API donne la **même réponse**, dans le **même temps**, que le compte existe ou non, et limite le nombre d'essais par compte et par adresse IP.

## Explication

### L'énumération de comptes

Imaginons une connexion qui répond « compte inconnu » pour un courriel absent, et « mot de passe incorrect » pour un bon courriel. Un attaquant envoie une liste de milliers de courriels et garde ceux qui donnent « mot de passe incorrect » : il connaît maintenant nos utilisateurs. Il peut ensuite :

- essayer sur ces comptes les mots de passe fuités ailleurs (beaucoup de gens réutilisent les mêmes) : c'est le *credential stuffing* ;
- leur envoyer des courriels d'hameçonnage crédibles (« votre compte Carnet de voyage… »).

Le sujet l'interdit explicitement : « un mot de passe erroné et un compte inexistant produisent la même réponse, afin de ne pas permettre l'énumération des comptes » (§ 3.1).

### Même réponse

| Cas | Réponse de `POST /auth/login` |
| --- | --- |
| Courriel inconnu | `401 INVALID_CREDENTIALS` « Invalid email or password » |
| Mauvais mot de passe | exactement la même |

Le message parle des deux (« courriel **ou** mot de passe ») : il ne dit pas lequel est faux.

### Même temps de réponse : l'attaque temporelle

Une réponse identique ne suffit pas. Vérifier un mot de passe avec bcrypt prend du temps exprès (environ 0,2 s sur nos machines avec le coût par défaut). Si le compte n'existe pas et que le serveur répond aussitôt, l'attaquant n'a qu'à **chronométrer** : réponse en 5 ms, pas de compte ; réponse en 200 ms, le compte existe. C'est une **attaque temporelle**.

Notre parade : sans compte, on compare quand même le mot de passe reçu à un **faux hachage**, créé avec le même coût. Les deux cas font le même travail, donc prennent le même temps.

Mesuré sur l'API, avec une vraie base :

| | Compte inexistant | Mauvais mot de passe |
| --- | --- | --- |
| Première version | **454 ms** | 221 ms |
| Version corrigée | 208 à 215 ms | 209 à 221 ms |

La première version calculait le faux hachage **au premier besoin** : la première connexion sans compte faisait deux calculs bcrypt au lieu d'un, et l'écart trahissait le compte inexistant. Il est maintenant calculé dès le démarrage de l'API. Leçon : une protection contre une attaque temporelle se **mesure**, elle ne se suppose pas.

### L'inscription : un conflit qui ne dit rien de plus

À l'inscription, un courriel déjà pris doit renvoyer « un conflit » qui « ne révèle pas si le compte existe déjà » (§ 3.1). Nous renvoyons `409 REGISTRATION_FAILED`, avec le message « Registration failed », sans citer le courriel ni la raison. Le mot de passe est haché **avant** de consulter la base, pour que le temps de réponse soit le même.

Limite assumée, et écrite dans les questions ouvertes : le statut 409 indique quand même qu'un compte existe. L'éviter tout à fait demanderait une réponse identique dans tous les cas, et donc de ne plus renvoyer de « conflit », contrairement à l'énoncé.

### Limiter les essais

Même sans énumération, un attaquant peut essayer des milliers de mots de passe sur un compte connu (attaque par **force brute**). La connexion accepte donc **3 essais sur 10 minutes**, puis répond `429 Too Many Requests`, avec l'en-tête `Retry-After` qui donne le nombre de secondes à attendre.

Ce qu'on compte est un vrai choix :

| Compter par | Avantage | Problème |
| --- | --- | --- |
| IP seule | simple | toute une salle derrière la même IP (le wifi de l'école en soutenance) partage 3 essais |
| Courriel seul | protège le compte | n'importe qui peut **bloquer le compte d'un autre** en se trompant exprès 3 fois |
| **IP + courriel** (notre choix) | protège chaque compte, sans bloquer la salle ni permettre de bloquer quelqu'un depuis ailleurs | un attaquant qui change d'IP peut continuer, plus lentement |

Le compteur est le middleware `rateLimit` du framework, avec une clé personnalisée `ip|courriel`. Il compte toutes les tentatives, réussies comprises.

### Le même principe ailleurs dans le projet

- **404 plutôt que 403** pour une ressource interdite (§ 2.9) : un 403 dirait « elle existe, mais pas pour toi ».
- **Le service de fichiers** répond 404 à tout chemin forgé, même s'il existe quelque chose à cet endroit.
- **« Mot de passe oublié »**, que nous n'avons pas fait (hors sujet, et l'envoi de courriels demanderait une dépendance interdite), suivrait la même règle : « si ce courriel a un compte, un message vient d'être envoyé », dans tous les cas.

## Dans notre projet

- La connexion, le faux hachage et le 409 : [`controllers/accounts.ts`](../../apps/api/src/controllers/accounts.ts) (`login`, `register`, `getDummyHash`).
- La limite d'essais, avec sa clé IP + courriel : [`routes/accounts.ts`](../../apps/api/src/routes/accounts.ts).
- Le limiteur lui-même (fenêtre glissante, 429, `Retry-After`) : [`rate-limit.ts`](../../packages/framework/src/middlewares/rate-limit.ts).
- Le courriel mis en minuscules, pour que « Marie@X.fr » et « marie@x.fr » soient le même compte (sinon un même courriel pourrait avoir deux comptes) : [`users.ts`](../../apps/api/src/users.ts).
- Le mode d'emploi des routes : section « Comptes » du [README](../../README.md#comptes).
- Le sujet : [§ 3.1](../sujet.md) (comptes) et [§ 2.9](../sujet.md) (aucune fuite d'information) ; le point 3 des [questions ouvertes](../questions-ouvertes.md).

## Questions possibles en soutenance

**Qu'est-ce que l'énumération de comptes, et pourquoi est-ce grave ?**
C'est découvrir quels courriels ont un compte, en comparant les réponses de l'API. L'attaquant obtient une liste de cibles, sur lesquelles il essaie des mots de passe fuités ailleurs ou envoie de l'hameçonnage.

**Votre connexion renvoie le même message dans les deux cas. Est-ce suffisant ?**
Non : il faut aussi le même temps de réponse. Sans compte, bcrypt ne tournerait pas, et la réponse arriverait bien plus vite. On compare donc le mot de passe à un faux hachage du même coût.

**Comment avez-vous vérifié que les temps sont identiques ?**
En mesurant sur l'API branchée à une vraie base, plusieurs fois par cas. La mesure a d'ailleurs révélé un défaut : la première connexion sans compte prenait le double, parce que le faux hachage était calculé à ce moment-là. Il est maintenant calculé au démarrage.

**Pourquoi hacher le mot de passe avant de regarder si le courriel est pris, à l'inscription ?**
Pour que le temps de réponse ne dépende pas de l'existence du compte : sinon le refus (sans hachage) serait plus rapide que la création (avec hachage).

**Votre 409 ne révèle-t-il pas quand même que le compte existe ?**
Si, le statut le révèle ; c'est une limite assumée. L'énoncé demande explicitement un conflit, donc un 409. Nous en retirons tout ce qui en dirait plus (courriel, raison), et le temps de réponse est le même.

**Pourquoi compter les essais par IP et par courriel, et pas l'un des deux ?**
Par IP seule, une salle entière derrière la même IP serait bloquée après 3 essais. Par courriel seul, n'importe qui pourrait bloquer le compte de quelqu'un d'autre en se trompant exprès. La combinaison protège chaque compte sans ces deux effets.

**Que renvoie l'API au 4ᵉ essai, et comment le client sait-il quand réessayer ?**
`429 Too Many Requests`, avec l'en-tête `Retry-After` qui donne le nombre de secondes d'attente (599 juste après le 4ᵉ essai).

**Pourquoi mettre le courriel en minuscules ?**
La contrainte `UNIQUE` de PostgreSQL tient compte des majuscules : sans normalisation, « Marie@X.fr » et « marie@x.fr » pourraient être deux comptes, et la connexion échouerait selon la façon de taper son adresse.

## Pour aller plus loin

- [OWASP : Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) : messages d'erreur génériques, temps de réponse, limitation des essais.
- [OWASP : Testing for Account Enumeration](https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/03-Identity_Management_Testing/04-Testing_for_Account_Enumeration_and_Guessable_User_Account) : comment un testeur cherche à énumérer les comptes.
- [OWASP : Credential Stuffing Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html) : l'attaque qui suit l'énumération.
- [Wikipédia : attaque temporelle](https://fr.wikipedia.org/wiki/Attaque_temporelle) : deviner un secret en mesurant le temps de calcul.
- [MDN : 429 Too Many Requests](https://developer.mozilla.org/fr/docs/Web/HTTP/Status/429) et [MDN : `Retry-After`](https://developer.mozilla.org/fr/docs/Web/HTTP/Reference/Headers/Retry-After).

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
