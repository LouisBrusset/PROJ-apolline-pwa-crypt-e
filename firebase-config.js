// ─────────────────────────────────────────────────────────────────────────────
//  Configuration Firebase de « Bulle Secrète »
//
//  1. Console Firebase → ⚙️ Paramètres du projet → « Vos applications » → </> (Web)
//  2. Copie l'objet `firebaseConfig` proposé et remplace les valeurs ci-dessous.
//
//  Ces valeurs ne sont PAS des secrets : elles identifient seulement le projet
//  Firebase et finissent de toute façon dans le navigateur. La vraie protection,
//  c'est le chiffrement de bout en bout (la phrase secrète ne quitte jamais
//  l'appareil) + les règles de sécurité du dossier firebase/.
// ─────────────────────────────────────────────────────────────────────────────

export const firebaseConfig = {
  apiKey: "REMPLACE_MOI",
  authDomain: "REMPLACE_MOI.firebaseapp.com",
  projectId: "REMPLACE_MOI",
  storageBucket: "REMPLACE_MOI.firebasestorage.app",
  messagingSenderId: "REMPLACE_MOI",
  appId: "REMPLACE_MOI",
};

export const appOptions = {
  // Où ranger les photos et vidéos (toujours chiffrées) :
  //  - "storage"   : Firebase Storage. Gros fichiers acceptés (vidéos jusqu'à 60 Mo),
  //                  mais il faut le forfait Blaze et configurer le CORS (voir README).
  //  - "firestore" : découpées en morceaux dans Firestore. Marche avec le forfait
  //                  gratuit Spark, mais fichiers limités à 15 Mo.
  mediaBackend: "storage",
};
