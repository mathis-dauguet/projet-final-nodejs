# Le téléversement sûr : multipart, type réel, nom généré, chemin forgé

| Auteur | Date | Catégorie |
| --- | --- | --- |
| Adrien | 2026-12-08 | Framework |

**En bref** : un navigateur envoie un fichier dans un corps `multipart/form-data`, découpé par une « frontière ». Le framework le découpe lui-même, reconnaît le vrai type du fichier par ses premiers octets, l'enregistre sous un nom qu'il invente, et le renvoie ensuite en flux, sans jamais accepter un chemin qui sortirait du répertoire de stockage. Tout ce que le client annonce (nom, type) est considéré comme faux jusqu'à preuve du contraire.

## Explication

### À quoi ressemble un corps multipart

Un formulaire avec un champ texte et un fichier part ainsi :

```
Content-Type: multipart/form-data; boundary=----frontiere42

------frontiere42
Content-Disposition: form-data; name="displayName"

Adrien
------frontiere42
Content-Disposition: form-data; name="avatar"; filename="moi.png"
Content-Type: image/png

<les octets du fichier>
------frontiere42--
```

- La **frontière** (`boundary`) est choisie par le navigateur, annoncée dans l'en-tête `Content-Type`, et répétée entre chaque partie, précédée de `--`.
- Chaque **partie** a ses propres en-têtes, une ligne vide, puis son contenu. `filename` présent : c'est un fichier ; absent : c'est un champ texte.
- La dernière frontière se termine par `--`.

Notre parseur ([`multipart.ts`](../../packages/framework/src/files/multipart.ts)) cherche les frontières avec `Buffer.indexOf`. Le contenu d'une partie s'arrête à `\r\n--frontière` : il peut donc contenir n'importe quel octet, y compris des retours à la ligne. C'est le navigateur qui garantit que la frontière n'apparaît pas dans les données. Tout corps mal formé (frontière absente, en-têtes tronqués, partie sans nom) est refusé en 400 `INVALID_MULTIPART`.

### Lu en entier, mais borné

Le middleware `multipart` lit le corps entier en mémoire, puis le découpe. C'est plus simple à écrire, à tester et à expliquer qu'une lecture morceau par morceau, où la frontière peut tomber à cheval sur deux morceaux. La mémoire reste bornée :

- une taille annoncée (`Content-Length`) trop grande est refusée **avant** de lire quoi que ce soit (413) ;
- la lecture s'arrête dès que la limite est dépassée, même sans `Content-Length` ;
- chaque fichier est limité par `UPLOAD_MAX_SIZE` (413 `FILE_TOO_LARGE`), et le nombre de fichiers et de champs est limité (400).

Le sujet n'exige le streaming que pour **servir** les fichiers (§ 2.8), pas pour les recevoir.

### Le client peut mentir : on regarde le contenu

L'en-tête `Content-Type: image/png` d'une partie, comme l'extension `.png` du nom, sont écrits par le client : un attaquant peut envoyer un script en l'appelant `photo.png`. On reconnaît donc le **vrai type** par les premiers octets du fichier, sa « signature » ou « nombre magique » :

| Type | Premiers octets |
| --- | --- |
| PNG | `89 50 4E 47 0D 0A 1A 0A` (`‰PNG` puis des retours à la ligne) |
| JPEG | `FF D8 FF` |
| GIF | `GIF87a` ou `GIF89a` |
| WebP | `RIFF`, 4 octets de taille, puis `WEBP` |

Si la signature est inconnue, ou si le type reconnu n'est pas dans `UPLOAD_ALLOWED_TYPES`, le fichier est refusé en 415 `UNSUPPORTED_MEDIA_TYPE`. Un SVG est refusé : c'est du texte qui peut contenir du JavaScript.

### Le nom du client n'est jamais un chemin

Si on enregistrait le fichier sous le nom envoyé, un nom comme `../../etc/passwd` ou `../apps/api/src/main.ts` écrirait **en dehors** du répertoire de stockage : c'est une attaque par **traversée de répertoire** (path traversal). Le sujet l'interdit explicitement (§ 2.8).

`saveUpload` invente donc le nom : un UUID aléatoire, plus l'extension du **type reconnu**, par exemple `3f2a9c1e-….png`. Le nom du client reste disponible dans `originalName`, comme simple information. Le fichier est écrit avec le drapeau `wx`, qui échoue plutôt que d'écraser un fichier existant.

Autre choix : le middleware **n'écrit rien sur le disque**. Le contrôleur valide d'abord le reste de la requête, puis appelle `saveUpload`. Une requête refusée en cours de route ne laisse donc pas de fichier orphelin.

### Servir un fichier sans sortir du répertoire

La route `/uploads/{path*}` reçoit un chemin choisi par le client. `serveUpload` le vérifie deux fois :

1. **Sur le texte** ([`paths.ts`](../../packages/framework/src/files/paths.ts)) : refus d'un chemin absolu, d'un octet nul, d'une barre oblique inverse, et de tout segment vide, `.`, `..` ou caché (`.env`). Sans ces segments, le chemin reste forcément sous le répertoire.
2. **Sur le disque** : `realpath` résout les liens symboliques, puis on vérifie que le fichier réel est bien dans le répertoire. Un lien `photo.png` → `/etc/passwd` est ainsi refusé.

Les variantes encodées sont bloquées aussi, à deux endroits. `%2e%2e` est traité comme `..` dès l'analyse de l'URL, qui remonte d'un niveau : `/uploads/%2e%2e/%2e%2e/etc/passwd` devient `/etc/passwd`, qui ne correspond plus à la route des fichiers (404 du routeur). `%2f` (une barre encodée) n'est pas touché par l'URL, mais le routeur décode le paramètre : `..%2f..%2fetc%2fpasswd` devient `../../etc/passwd`, refusé par la première vérification. Un test envoie ces URL brutes à travers le vrai serveur.

La réponse est toujours **404**, jamais 403 : un 403 confirmerait qu'il y a quelque chose à cet endroit (§ 2.9).

### Le streaming : envoyer sans charger

`serveUpload` renvoie un flux (`createReadStream`) au lieu du contenu. Le kernel le branche sur la réponse HTTP : le fichier part par morceaux de 64 Kio, et la mémoire ne dépend pas de la taille du fichier. Mesuré : un fichier de 200 Mo servi par le kernel fait monter la mémoire de 77 Mo au pic, client compris dans le même processus.

## Dans notre projet

- Le parseur : [`multipart.ts`](../../packages/framework/src/files/multipart.ts).
- Les signatures : [`file-type.ts`](../../packages/framework/src/files/file-type.ts).
- Le middleware, l'enregistrement et la suppression : [`upload.ts`](../../packages/framework/src/files/upload.ts) (`multipart`, `uploadedFile`, `saveUpload`, `deleteUpload`).
- La vérification des chemins : [`paths.ts`](../../packages/framework/src/files/paths.ts), et le service : [`serve.ts`](../../packages/framework/src/files/serve.ts).
- Les tests, avec un répertoire temporaire neuf par test : [`files-serve.test.ts`](../../packages/framework/tests/files-serve.test.ts) (chemins forgés, liens symboliques, bout en bout), [`files-upload.test.ts`](../../packages/framework/tests/files-upload.test.ts), [`files-multipart.test.ts`](../../packages/framework/tests/files-multipart.test.ts).
- Le mode d'emploi : section « Fichiers » de [`framework.md`](../framework.md#fichiers).
- Les réglages : `UPLOAD_DIR`, `UPLOAD_MAX_SIZE` et `UPLOAD_ALLOWED_TYPES` dans `.env` ; en production, le volume Docker `uploads`.
- Le sujet : [§ 2.8](../sujet.md) (upload et service de fichiers) et [§ 2.10](../sujet.md) (« le téléversement et le refus d'un chemin forgé » doivent être testés).

## Questions possibles en soutenance

**Pourquoi ne pas faire confiance au `Content-Type` envoyé avec le fichier ?**
Il est écrit par le client, comme le nom du fichier : un attaquant peut annoncer `image/png` pour n'importe quoi. On reconnaît le type par les premiers octets du fichier, que le client ne peut pas falsifier sans que le fichier devienne réellement une image de ce type.

**Pourquoi générer le nom du fichier ?**
Un nom contenant un séparateur de chemin (`../../etc/passwd`) permettrait d'écrire en dehors du répertoire de stockage. Un UUID ne contient aucun séparateur, ne peut pas entrer en collision avec un fichier existant, et ne se devine pas.

**D'où vient l'extension du fichier enregistré ?**
Du type reconnu par le contenu, pas du nom du client. Un script renommé `photo.png` n'est pas reconnu, donc refusé ; il n'est jamais enregistré.

**Qu'est-ce qu'une traversée de répertoire, et comment la bloquez-vous ?**
C'est utiliser `..` (ou un chemin absolu) pour atteindre un fichier hors du répertoire prévu, par exemple `/uploads/../../.env`. On refuse tout segment `..`, `.`, vide ou caché, tout chemin absolu, l'octet nul et la barre oblique inverse ; puis on vérifie sur le disque, liens symboliques résolus, que le fichier est bien dans le répertoire.

**Et si l'attaquant encode les points : `%2e%2e` ?**
`%2e%2e` est traité comme `..` dès l'analyse de l'URL : la requête remonte hors de `/uploads` et ne trouve plus de route (404). Une barre encodée (`..%2f..%2f`) passe l'analyse de l'URL, mais le routeur décode le paramètre, et le `..` obtenu est refusé par le service. Un test envoie ces URL brutes à travers le vrai serveur.

**Pourquoi 404 et pas 403 pour un chemin interdit ?**
Un 403 dirait « il y a quelque chose ici, mais pas pour toi ». Le 404 ne révèle rien, comme l'exige le § 2.9.

**Pourquoi lire le corps entier, alors que le sujet parle de streaming ?**
Le streaming est exigé pour servir les fichiers, pas pour les recevoir. Lire le corps entier est plus simple et plus sûr à tester ; la taille est bornée avant et pendant la lecture, donc un client ne peut pas saturer la mémoire.

**Comment prouvez-vous que le service n'a pas chargé le fichier en mémoire ?**
Il renvoie un flux (`createReadStream`), que le kernel envoie morceau par morceau. Une mesure sur un fichier de 200 Mo montre une hausse de mémoire bien inférieure à sa taille.

**Pourquoi rien n'est écrit sur le disque avant `saveUpload` ?**
Pour qu'une requête refusée après la lecture du formulaire (422 sur un champ, 403...) ne laisse pas de fichier orphelin. Le contrôleur enregistre le fichier seulement quand tout le reste est valide.

## Pour aller plus loin

- [RFC 7578](https://datatracker.ietf.org/doc/html/rfc7578) : le format `multipart/form-data`.
- [RFC 2046, § 5.1.1](https://datatracker.ietf.org/doc/html/rfc2046#section-5.1.1) : la frontière, le préambule et l'épilogue.
- [OWASP : File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) : les règles d'un téléversement sûr (type réel, nom généré, taille).
- [OWASP : Path Traversal](https://owasp.org/www-community/attacks/Path_Traversal) : l'attaque par traversée de répertoire et ses variantes encodées.
- [Liste des signatures de fichiers](https://en.wikipedia.org/wiki/List_of_file_signatures) (en anglais) : les « nombres magiques » de chaque format.
- [MDN : FormData](https://developer.mozilla.org/fr/docs/Web/API/FormData) : comment un navigateur construit un formulaire multipart.
- [MDN : types MIME](https://developer.mozilla.org/fr/docs/Web/HTTP/MIME_types) : `image/png`, `application/octet-stream`...
- [Node.js : `fs.createReadStream`](https://nodejs.org/api/fs.html#fscreatereadstreampath-options) : la lecture d'un fichier en flux.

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
