# 💖 Bulle Secrète

Une petite messagerie **privée et chiffrée de bout en bout** pour deux personnes, sous forme de **PWA** (application web installable sur l'écran d'accueil). Une seule base de code, une seule adresse, qui marche sur **iPad (Safari)** et **Android (Chrome)**.

- Messages texte, emoji, **photos et vidéos**, tous chiffrés sur l'appareil avant d'être envoyés.
- Firebase (Firestore + Storage) sert uniquement d'entrepôt : il ne voit **que du chiffré**.
- Pas de serveur à maintenir, pas d'étape de build : HTML / CSS / JS vanilla, Web Crypto natif.
- Mise à jour en temps réel quand l'app est ouverte, récupération des messages manqués à la réouverture. Pas de notifications push.

---

## Sommaire

1. [Structure du projet](#structure-du-projet)
2. [Étape 1 : créer le projet Firebase](#étape-1--créer-le-projet-firebase)
3. [Étape 2 : coller les règles de sécurité](#étape-2--coller-les-règles-de-sécurité)
4. [Étape 3 : déployer sur Netlify](#étape-3--déployer-sur-netlify)
5. [Étape 4 : installer l'app sur l'iPad et sur Android](#étape-4--installer-lapp-sur-lipad-et-sur-android)
6. [Étape 5 : choisir la phrase secrète](#étape-5--choisir-la-phrase-secrète)
7. [Comment fonctionne le chiffrement](#comment-fonctionne-le-chiffrement)
8. [Limites (à lire honnêtement)](#limites-à-lire-honnêtement)
9. [Écarts volontaires par rapport au cahier des charges](#écarts-volontaires-par-rapport-au-cahier-des-charges)
10. [Tests](#tests)
11. [Maintenance et dépannage](#maintenance-et-dépannage)

---

## Structure du projet

```
index.html             interface + style (CSS inline) + logique (JS inline, module ES)
firebase-config.js     configuration Firebase (valeurs à remplir) + choix du stockage des médias
sw.js                  service worker (cache de la coquille de l'app)
manifest.webmanifest   manifeste PWA
icons/
  icon.svg             source de l'icône (bulle + cadenas à serrure en cœur)
  icon-192.png         icône Android
  icon-512.png         icône Android / écran de démarrage
  apple-touch-icon.png icône iPad (180×180)
fonts/
  fredoka-latin.woff2  police arrondie Fredoka (licence OFL), hébergée localement
firebase/
  firestore.rules      règles de sécurité Firestore
  storage.rules        règles de sécurité Storage
  cors.json            configuration CORS du bucket Storage
firebase.json          (optionnel) pour publier les règles avec la CLI Firebase
netlify.toml           déploiement Netlify + en-têtes de sécurité (CSP…)
tests/crypto.test.mjs  tests du chiffrement (Node 20+)
```

---

## Étape 1 : créer le projet Firebase

1. Va sur <https://console.firebase.google.com> et clique sur **Créer un projet**. Google Analytics est inutile : désactive-le.
2. Dans le projet, clique sur l'icône **`</>` (Web)** pour ajouter une application web. Donne-lui un nom, par exemple « Bulle ». Ne coche **pas** Firebase Hosting.
3. Firebase affiche un objet `firebaseConfig`. **Copie ses valeurs dans [`firebase-config.js`](firebase-config.js)** à la place des `REMPLACE_MOI`.
   > Ces valeurs ne sont pas des secrets : elles identifient seulement le projet et sont de toute façon visibles dans le navigateur. On peut les committer. La vraie protection, c'est la phrase secrète, qui ne quitte jamais les appareils.
4. Menu **Créer → Firestore Database → Créer une base de données**
   - emplacement : de préférence en Europe (par ex. `europe-west1` ou `eur3`) ;
   - mode : **production** (les règles de l'étape 2 remplaceront celles par défaut).

### Où ranger les photos et vidéos ? (deux options)

Le choix se fait dans `firebase-config.js`, champ `appOptions.mediaBackend`.

| | **`"storage"`** (par défaut) | **`"firestore"`** |
|---|---|---|
| Forfait Firebase | **Blaze** (paiement à l'usage, avec une part gratuite) | **Spark** (gratuit, sans carte bancaire) |
| Taille max | photo 20 Mo, **vidéo 60 Mo** | photo et vidéo **15 Mo** |
| Configuration en plus | activer Storage + configurer le **CORS** (voir plus bas) | rien |
| Espace gratuit | selon la région du bucket | 1 Gio au total dans Firestore |

> ℹ️ Depuis fin 2024, Firebase exige le forfait **Blaze** pour créer un bucket Storage. Si tu ne veux pas renseigner de carte bancaire, choisis `"firestore"`. Les photos sont de toute façon recompressées (2048 px max), donc 15 Mo suffisent largement pour des photos et des vidéos courtes.

**Si tu choisis `"storage"` :**

1. Passe le projet au forfait **Blaze** et **crée tout de suite une alerte de budget** (par ex. 1 €) dans *Utilisation et facturation*.
2. Menu **Créer → Storage → Commencer**, en mode production.
3. Le CORS se configure **après** le déploiement, quand tu connais l'adresse du site (voir l'étape 3).

---

## Étape 2 : coller les règles de sécurité

**Firestore :** Console → Firestore Database → onglet **Règles**. Remplace tout par le contenu de [`firebase/firestore.rules`](firebase/firestore.rules), puis clique sur **Publier**.

**Storage** (seulement avec `"storage"`) : Console → Storage → onglet **Règles**. Remplace tout par [`firebase/storage.rules`](firebase/storage.rules), puis clique sur **Publier**.

> Alternative en ligne de commande : `npx firebase-tools login`, puis `npx firebase-tools deploy --only firestore:rules,storage --project <id-du-projet>` (utilise `firebase.json`).

Ce que font ces règles :

- **pas de comptes, mais une « capacité »** : on ne peut lire une conversation qu'en connaissant son identifiant, c'est-à-dire 64 caractères hexadécimaux dérivés de la phrase secrète. Impossible de lister les conversations existantes ;
- **ajout seul** : un message ou un fichier ne peut être ni modifié ni supprimé ;
- **format strict** : un message ne contient que `{v, iv, ct, ts}`, avec des tailles bornées. Les fichiers sont limités en taille et en type (`application/octet-stream`) ;
- **horodatage serveur imposé** (`ts == request.time`).

> La console Firebase peut afficher un avertissement du genre « vos règles autorisent un accès public ». C'est attendu : l'accès est conditionné à la connaissance de l'identifiant, et tout ce qu'on peut lire est chiffré.

---

## Étape 3 : déployer sur Netlify

Le site est **100 % statique** : aucune commande de build.

**Option A : glisser-déposer (le plus simple)**

1. <https://app.netlify.com> → **Add new site → Deploy manually**.
2. Glisse le dossier du projet entier dans la zone de dépôt.

**Option B : depuis le dépôt Git (mises à jour automatiques)**

1. Pousse le repo sur GitHub, GitLab ou Bitbucket.
2. Netlify → **Add new site → Import an existing project** → choisis le repo.
3. Laisse *Build command* vide. *Publish directory* vaut `.`, ce que `netlify.toml` règle déjà.

Netlify donne une adresse du type `https://nom-du-site.netlify.app` (modifiable dans *Site configuration → Change site name*). Le HTTPS est automatique, et il est **obligatoire** pour le chiffrement et l'installation PWA.

Le fichier [`netlify.toml`](netlify.toml) ajoute des en-têtes de sécurité :

- une **CSP** stricte : seuls nos fichiers, le SDK Firebase et les API Google sont autorisés ;
- l'anti-iframe ;
- `no-referrer` ;
- `no-cache` sur `sw.js` pour que les mises à jour arrivent vite.

### Configurer le CORS (seulement avec `"storage"`)

Sans cette étape, les photos et vidéos s'envoient bien mais **ne s'affichent pas** (« Impossible d'ouvrir ce fichier »).

1. Dans [`firebase/cors.json`](firebase/cors.json), remplace `https://REMPLACE-MOI.netlify.app` par l'adresse exacte du site, sans `/` final.
2. Ouvre <https://console.cloud.google.com>, sélectionne le même projet, puis clique sur l'icône **Cloud Shell** (`>_`) en haut à droite.
3. Dans Cloud Shell, crée le fichier, puis applique-le en remplaçant le nom du bucket. Il est affiché dans la console Firebase → Storage, par ex. `mon-projet.firebasestorage.app` :
   ```bash
   cat > cors.json <<'EOF'
   [{"origin": ["https://nom-du-site.netlify.app"], "method": ["GET"], "maxAgeSeconds": 3600}]
   EOF
   gcloud storage buckets update gs://mon-projet.firebasestorage.app --cors-file=cors.json
   ```

### Alternative : GitHub Pages

Le code marche aussi tel quel sur GitHub Pages : *Settings → Pages → Deploy from a branch → `main` / root*. Tous les chemins sont relatifs, donc un sous-dossier `https://pseudo.github.io/repo/` convient. Les en-têtes de `netlify.toml` ne s'appliquent pas sur GitHub Pages. L'app fonctionne quand même, mais sans la CSP.

---

## Étape 4 : installer l'app sur l'iPad et sur Android

### iPad (Safari)

1. Ouvre l'adresse du site dans **Safari**.
2. Touche le bouton **Partager** (carré avec une flèche ⬆️), puis **« Sur l'écran d'accueil »**, puis **Ajouter**.
3. **Ferme Safari et ouvre « Bulle » depuis l'écran d'accueil.** C'est là, et pas dans Safari, qu'il faut faire la configuration. Sur iPadOS, l'app installée a son propre espace de stockage, séparé de Safari. En plus, Safari efface les données des sites non installés après quelques jours sans visite.

### Android (Chrome)

1. Ouvre l'adresse dans **Chrome**.
2. Touche **« Installer l'app »** dans l'écran d'accueil de Bulle, ou menu ⋮ → **Installer l'application** (ou « Ajouter à l'écran d'accueil »).
3. Ouvre **Bulle** depuis l'écran d'accueil.

---

## Étape 5 : choisir la phrase secrète

1. Sur chaque appareil : **C'est parti**, puis le prénom (c'est ce que l'autre verra).
2. Choisissez **ensemble, à l'oral** (pas par message !) une phrase secrète d'**au moins 3 mots**. Plus elle est longue, mieux c'est : 5 mots, c'est parfait. Le bouton **🎲 Invente-moi une phrase** en propose une au hasard (5 mots tirés au hasard parmi 259, soit environ 40 bits d'entropie, multipliés par le coût de PBKDF2).
3. Tapez **la même phrase** sur les deux appareils. Les majuscules, les espaces en trop et les apostrophes « typographiques » de l'iPad ne comptent pas.
4. L'app affiche alors **4 emoji secrets**. **Comparez-les** : ils doivent être identiques sur les deux appareils. S'ils sont différents, la phrase n'est pas la même et vous ne vous verrez pas : recommencez via *Réglages → Changer la phrase secrète*.

C'est tout : la conversation est ouverte. ✨

---

## Comment fonctionne le chiffrement

Tout se passe dans le navigateur, avec l'API **Web Crypto** native. Aucune bibliothèque crypto externe.

```
phrase secrète
   │  normalisation (Unicode NFC, minuscules, espaces, apostrophes ’ → ')
   ▼
PBKDF2-HMAC-SHA256, 600 000 itérations, sel fixe propre à l'app
   │
   ▼  256 bits « maîtres »
   ├─ HKDF-SHA256 (info « cle-messages »)        → clé AES-GCM 256 bits, NON exportable
   ├─ HKDF-SHA256 (info « id-conversation »)     → identifiant Firestore (64 hex)
   └─ HKDF-SHA256 (info « emoji-verification ») → 4 emoji affichés à l'écran (jamais envoyés)
```

- **Messages** : le contenu complet (texte, prénom, type, identifiant d'appareil, heure, infos sur le média) est mis en JSON, **complété jusqu'à un multiple de 256 octets**, ce qui masque la longueur exacte. Il est ensuite chiffré en **AES-GCM** avec un **IV aléatoire de 12 octets par message**. Firestore ne stocke que `{v, iv, ct, ts}`.
- **Données associées (AAD)** : chaque chiffré est lié à sa conversation et à l'identifiant de son document. Un message copié ailleurs, rejoué ou modifié est **rejeté** au déchiffrement (intégrité GCM).
- **Photos et vidéos** :
  - les photos sont d'abord **recompressées** (2048 px, JPEG), ce qui **supprime les métadonnées EXIF, dont la position GPS** ;
  - les fichiers sont ensuite chiffrés en AES-GCM (IV aléatoire, AAD liée à leur identifiant aléatoire) et envoyés sous forme de blob opaque `application/octet-stream` ;
  - leur type, leur taille et leurs dimensions ne voyagent qu'**à l'intérieur** du message chiffré ;
  - à l'affichage, ils sont téléchargés puis déchiffrés en mémoire, seulement quand ils arrivent à l'écran.
- **La phrase secrète ne quitte jamais l'appareil et n'est pas conservée.** Seule la clé AES dérivée est gardée, dans IndexedDB, sous forme de `CryptoKey` **non exportable** : un script ne peut pas en extraire les octets. La clé est retrouvée automatiquement au lancement suivant.
- Le cache local de Firestore, qui permet le démarrage rapide et l'envoi hors ligne, ne contient lui aussi **que du chiffré**.

Vérification : dans la console Firebase, ouvre un document de `conversations/<id>/messages`. Tu ne verras que du base64 illisible. Les fichiers de Storage sont du bruit aléatoire.

---

## Limites (à lire honnêtement)

L'interface ne sur-promet pas, et ce README non plus :

- **Tout repose sur la phrase secrète.** Quelqu'un qui la connaît peut lire tous les messages, passés et futurs. Il n'y a pas de « confidentialité persistante » à la Signal (pas de rotation de clé par message) : sans serveur, ce n'est pas réaliste. Une phrase longue (5 mots ou plus) rend une attaque par force brute impraticable, mais une phrase courte et devinable reste faible.
- **Les deux appareils partagent la même clé.** Techniquement, chacun pourrait fabriquer un message « au nom » de l'autre. Pour une conversation à deux, c'est sans importance.
- **Les métadonnées restent visibles par Firebase / Google** : l'heure des messages, leur nombre, leur taille approximative (par tranches de 256 octets) et la taille des fichiers. Pas leur contenu.
- **Un appareil déverrouillé donne accès à l'app.** Mettez un code de verrouillage sur l'iPad et le téléphone.
- **Captures d'écran** : rien ne les empêche.
- **Les messages ne sont jamais supprimés côté serveur** (règles en ajout seul). « Vider la conversation » ne cache les messages que sur l'appareil. Pour une purge complète, supprime la collection `conversations` dans la console Firebase.
- **Vidéos** : elles ne sont pas réencodées, leurs métadonnées internes restent donc présentes, mais chiffrées.
- **Abus du projet** : la configuration Firebase est publique par nature, donc un tiers pourrait écrire des données chiffrées inutiles dans d'autres « conversations ». Il ne pourrait jamais lire les vôtres. Les quotas du forfait gratuit, ou ton alerte de budget sur Blaze, limitent l'impact. Pour aller plus loin, active **Firebase App Check** (reCAPTCHA Enterprise).

---

## Écarts volontaires par rapport au cahier des charges

| Cahier des charges | Ce qui est fait | Pourquoi |
|---|---|---|
| Identifiant de conversation = SHA-256 du secret avec un sel distinct | Identifiant = **HKDF-SHA256** (info distincte) appliqué **après PBKDF2** | Un simple SHA-256 du secret, visible dans Firestore, aurait permis de tester des milliards de phrases par seconde **sans payer le coût de PBKDF2**, ce qui affaiblissait tout le chiffrement. Ici, deviner l'identifiant coûte autant que deviner la clé. |
| Secret stocké en `localStorage` | Seule la **clé dérivée non exportable** est stockée (IndexedDB) | La phrase n'est plus lisible en clair sur l'appareil. Repli automatique sur `localStorage` si un navigateur refusait de stocker la clé. |
| PBKDF2 ≥ 200 000 itérations | **600 000** itérations | Recommandation OWASP actuelle pour PBKDF2-SHA256. Environ 0,2 à 1 s, une seule fois à la configuration. |
| Hébergement GitHub Pages | **Netlify** (GitHub Pages reste compatible) | À ta demande ; Netlify permet en plus les en-têtes de sécurité (CSP). |
| Médias dans Firebase Storage | Storage **ou** Firestore (au choix) | Storage exige désormais le forfait Blaze ; le mode Firestore permet de rester 100 % gratuit. |

---

## Tests

```bash
node tests/crypto.test.mjs     # Node 20 ou plus, aucune dépendance
```

Ce script extrait le bloc crypto **directement depuis `index.html`** (c'est exactement le code exécuté dans le navigateur). Il vérifie notamment :

- la dérivation identique sur deux « appareils » malgré des différences de saisie ;
- la clé non exportable ;
- les IV uniques ;
- le remplissage par blocs ;
- le rejet d'une mauvaise phrase, d'un message déplacé (AAD) ou modifié ;
- l'aller-retour des médias.

Tests manuels conseillés après déploiement :

- [ ] même 4 emoji sur les deux appareils ;
- [ ] texte, emoji, photo (caméra + galerie) et vidéo dans les deux sens ;
- [ ] un message envoyé pendant que l'autre app est fermée apparaît à sa réouverture ;
- [ ] dans la console Firebase, les documents et fichiers sont illisibles.

---

## Maintenance et dépannage

**Mettre à jour l'app** : modifie les fichiers et redéploie. Le service worker va chercher la version réseau en priorité, les appareils l'obtiennent donc au lancement suivant. Si tu ajoutes ou renommes des fichiers de la coquille, mets à jour la liste `SHELL` et incrémente `VERSION` dans [`sw.js`](sw.js).

**Changer de version du SDK Firebase** : constante `FB_VERSION` dans `index.html`, actuellement `13.5.1`, chargée depuis `https://www.gstatic.com/firebasejs/`.

| Problème | Solution |
|---|---|
| Écran « Presque prête ! » | `firebase-config.js` contient encore des `REMPLACE_MOI`. |
| « Accès refusé : vérifie les règles Firebase » | Les règles de l'étape 2 ne sont pas publiées, ou Firestore n'est pas créé. |
| On ne se voit pas l'une l'autre | Les 4 emoji secrets sont différents : la phrase n'est pas identique. Retapez-la via les réglages. |
| Photos/vidéos : « Impossible d'ouvrir ce fichier » | Mode `"storage"` : le CORS n'est pas configuré, ou l'adresse dans `cors.json` ne correspond pas exactement au site. |
| « Fichier trop lourd » | Limite de 60 Mo (Storage) ou 15 Mo (Firestore) pour les vidéos : filmer plus court. |
| Une vidéo de l'iPad ne se lit pas sur Android | L'iPad filme parfois en HEVC. Sur l'iPad : *Réglages → Appareil photo → Formats → « Le plus compatible »*. |
| Sur iPad, il faut retaper la phrase | La configuration a été faite dans Safari au lieu de l'app installée, ou les données du site ont été effacées. |
| Tout réinitialiser sur un appareil | *Réglages → Tout effacer de cet appareil*. |

---

Fait avec 💖 pour Apolline.
