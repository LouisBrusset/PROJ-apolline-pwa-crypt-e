// Service worker de « Bulle Secrète »
//
// Rôle : mettre en cache la coquille de l'app (HTML, config, icônes, police, SDK
// Firebase) pour une installation propre et un lancement rapide.
// Il NE touche PAS aux échanges avec Firestore / Storage (googleapis.com) :
// les messages viennent toujours du réseau (et du cache chiffré de Firestore).
//
// Pense à incrémenter VERSION quand tu modifies la liste ci-dessous.

const VERSION = "bulle-v1";
const SHELL_CACHE = `${VERSION}-shell`;
const SDK_CACHE = `${VERSION}-sdk`;

const SHELL = [
  "./",
  "./firebase-config.js",
  "./manifest.webmanifest",
  "./fonts/fredoka-latin.woff2",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Fichiers de l'app : réseau d'abord (pour avoir toujours la dernière
  // version), cache en secours (hors ligne).
  if (url.origin === self.location.origin) {
    event.respondWith(networkFirst(req));
    return;
  }

  // SDK Firebase sur gstatic : URL versionnée, donc immuable → cache d'abord.
  if (url.hostname === "www.gstatic.com" && url.pathname.startsWith("/firebasejs/")) {
    event.respondWith(cacheFirst(req));
  }
  // Tout le reste (Firestore, Storage…) passe directement, sans cache.
});

async function networkFirst(req) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    if (req.mode === "navigate") {
      const shell = await cache.match("./");
      if (shell) return shell;
    }
    throw err;
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(SDK_CACHE);
  const cached = await cache.match(req);
  if (cached) return cached;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}
