# Brief de construction : messagerie sécurisée (PWA)

Ce document est la consigne complète pour construire l'application. Lis-le en entier avant de coder, puis implémente l'ensemble. Pose-moi une question seulement si un choix est bloquant, sinon prends l'option recommandée indiquée.

## 1. Objectif

Construire une petite messagerie privée entre **deux personnes** (deux amies), sous forme de **PWA** (application web installable sur l'écran d'accueil). Elle doit marcher à la fois sur **iPadOS (Safari)** et sur **Android (Chrome)**, avec une seule base de code et une seule adresse.

L'usage réel : chacune ajoute la PWA à son écran d'accueil, elles saisissent une fois un secret commun, et elles peuvent ensuite s'envoyer des messages texte, des emoji, des photos et des vidéos, de façon chiffrée.

Public jeune. L'interface doit être **en français**, simple, lisible et rassurante.

## 2. Architecture décidée

- **PWA 100 % côté client**, pas de serveur applicatif à maintenir.
- **Stockage des messages via Firebase** (Firestore pour les messages, Firebase Storage pour les médias). C'est le seul composant cloud. Il ne sert que d'entrepôt : il ne doit jamais voir le contenu en clair.
- **Modèle dépôt puis récupération.** Pas de notifications push. Tant que l'app est ouverte, l'affichage se met à jour en temps réel (écoute Firestore `onSnapshot`). Quand l'app est fermée, rien ne tourne : l'utilisatrice la rouvre pour voir les nouveaux messages.
- **Hébergement du code** sur GitHub Pages (HTTPS), sans étape de build. Le code doit fonctionner tel quel, sans bundler.
- **Technologies** : HTML, CSS et JavaScript vanilla. Pas de framework lourd (ni React, ni Vue). SDK Firebase importé en modules depuis le CDN gstatic. API Web Crypto native du navigateur pour le chiffrement.

## 3. Chiffrement (priorité forte : le plus sécurisé possible)

Les messages et les médias doivent être chiffrés **de bout en bout**, côté client, avant tout envoi à Firebase. Firebase ne doit stocker que du chiffré. Le secret ne doit jamais quitter l'appareil.

Schéma à implémenter :

- Au premier lancement, chaque utilisatrice saisit un **secret partagé** commun (une phrase qu'elles se sont dite à l'oral, hors de l'app). Ce secret est stocké uniquement en `localStorage` de chaque appareil, jamais envoyé nulle part.
- **Dérivation de clé** : PBKDF2 (SHA-256, au moins 200000 itérations) à partir du secret partagé, pour obtenir une clé **AES-GCM 256 bits**.
- **Chiffrement des messages** : AES-GCM, avec un IV aléatoire de 12 octets **par message**, stocké à côté du chiffré. On chiffre le contenu complet du message (texte, nom de l'expéditrice, type) pour que même ces métadonnées ne soient pas en clair.
- **Identifiant de conversation** : dérivé du secret partagé par un hash SHA-256 avec un sel distinct de celui du chiffrement. Les deux appareils pointent ainsi sur le même espace Firestore sans que le secret soit déduisible depuis Firebase.
- **Médias (photos et vidéos)** : chiffrés côté client avec la même clé (AES-GCM) avant upload dans Firebase Storage, puis déchiffrés à l'affichage. Le fichier stocké est un blob chiffré, jamais l'image ou la vidéo en clair.

Limite honnête à garder en tête et à documenter dans le README : sans serveur, on ne vise pas la confidentialité persistante façon protocole Signal (pas de rotation de clés par message). La cible réaliste et solide ici est un chiffrement de bout en bout par secret partagé, qui garantit que Firebase et Google ne peuvent pas lire les messages. Ne pas sur-promettre dans l'interface.

## 4. Fonctionnalités (messagerie type WhatsApp)

- **Fil de discussion** en bulles : mes messages à droite (couleur pleine), ceux de l'autre à gauche, avec horodatage. Défilement automatique vers le bas à l'arrivée d'un message.
- **Envoi de texte** avec **emoji** (s'appuyer sur le clavier natif, et proposer en plus un petit sélecteur d'emoji accessible depuis un bouton).
- **Envoi de photos et de vidéos** : bouton pièce jointe avec `input type="file"` acceptant image et vidéo, et permettant aussi la capture directe (attribut `capture`). Les photos s'affichent en vignette dans la bulle, les vidéos avec un lecteur. Prévoir une limite de taille raisonnable et un message clair si le fichier est trop lourd.
- **Indicateurs** simples : état d'envoi, et un état de déchiffrement pendant le chargement des médias.
- **Identité** : au premier lancement, chaque utilisatrice choisit un prénom d'affichage, stocké en local et inclus (chiffré) dans ses messages.
- **Réglages** : un écran léger pour changer le secret partagé et le prénom, et effacer la conversation locale.

## 5. Icône (à créer par toi, Claude Code)

Tu dois **générer toi-même l'icône** de l'app, ne demande pas de fichier fourni. Propose un visuel simple et cohérent avec le thème, par exemple une bulle de message avec un petit cadenas. Produis les formats nécessaires à une PWA :

- `icon-192.png` (192x192)
- `icon-512.png` (512x512)
- `apple-touch-icon.png` (180x180) pour iPadOS

Tu peux la dessiner en SVG puis l'exporter en PNG, ou la générer via canvas. L'important est que l'icône s'affiche correctement une fois ajoutée à l'écran d'accueil sur iPad et sur Android.

## 6. Spécificités PWA

- **Manifest** (`manifest.webmanifest`) : `name`, `short_name`, `icons`, `start_url`, `display: standalone`, `theme_color`, `background_color`.
- **Balises meta** dans `index.html` : `viewport`, `theme-color`, `apple-touch-icon`, `apple-mobile-web-app-capable` et le titre, pour un rendu propre en plein écran sur iPad.
- **Service worker** (`sw.js`) : met en cache la coquille de l'app (HTML, CSS, JS, icônes) pour l'installation propre côté Android et un lancement rapide. Les messages, eux, viennent toujours du réseau. L'app doit rester fonctionnelle même si le service worker n'est pas supporté.

## 7. Structure de fichiers attendue

```
index.html            interface + style (CSS inline) + logique (JS inline)
firebase-config.js    configuration Firebase, avec des valeurs à remplir (placeholders)
sw.js                 service worker
manifest.webmanifest  manifeste PWA
icons/
  icon-192.png
  icon-512.png
  apple-touch-icon.png
README.md             mise en place et déploiement
```

Garde `index.html` comme fichier principal le plus autosuffisant possible (CSS et JS inline). Isole uniquement la configuration Firebase dans `firebase-config.js`.

## 8. Sécurité et configuration Firebase

- Ne mets aucun secret réel dans le repo. La config web Firebase n'est pas secrète par nature, mais laisse des placeholders clairs dans `firebase-config.js`.
- Propose des **règles de sécurité Firestore et Storage** raisonnables (limiter l'accès aux documents de conversation, borner la taille des documents et des fichiers). Même avec des règles permissives, le chiffrement de bout en bout fait que seul du chiffré est exposé, mais les règles doivent quand même être présentes et commentées.

## 9. README à produire

Rédige un `README.md` en français qui explique pas à pas :

1. Créer un projet Firebase gratuit, activer Firestore et Storage, récupérer la config web et la coller dans `firebase-config.js`.
2. Définir les règles de sécurité fournies.
3. Déployer le code sur GitHub Pages.
4. Ajouter la PWA à l'écran d'accueil, sur iPad (Safari, bouton Partager, Sur l'écran d'accueil) et sur Android (Chrome, Installer l'application).
5. Saisir le même secret partagé sur les deux appareils pour ouvrir la conversation.

## 10. Critères d'acceptation

- La même PWA s'installe et fonctionne sur iPadOS et Android.
- Les messages texte, emoji, photos et vidéos s'échangent correctement entre deux appareils partageant le même secret.
- Le contenu stocké dans Firebase est illisible sans le secret (vérifiable en inspectant Firestore et Storage).
- L'app se met à jour en temps réel tant qu'elle est ouverte, et récupère les messages manqués à la réouverture.
- L'icône générée s'affiche proprement sur l'écran d'accueil des deux plateformes.
- Aucun secret n'est transmis à Firebase ni présent dans le repo.
- Le code tourne sans étape de build, directement sur GitHub Pages.
