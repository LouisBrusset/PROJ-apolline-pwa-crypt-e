// Tests du bloc cryptographique d'index.html (exactement le même code que dans le navigateur).
// Lancer :  node tests/crypto.test.mjs      (Node 20+ : Web Crypto natif)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const html = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8");
const block = html.split("// ==== CRYPTO:START ====")[1]?.split("// ==== CRYPTO:END ====")[0];
assert.ok(block, "bloc CRYPTO introuvable dans index.html");

const exported = ["normalizeSecret", "secretStrength", "generatePassphrase", "deriveSecrets", "encryptPayload",
  "decryptPayload", "encryptBytes", "decryptBytes", "msgAad", "mediaAad", "randomId", "fromB64", "toB64",
  "FP_EMOJI", "PASSPHRASE_WORDS", "PBKDF2_ITERATIONS", "PAD_BLOCK"];
const C = new Function(`${block}\nreturn { ${exported.join(", ")} };`)();

let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log(`  ✔ ${name}`); }
  catch (e) { console.error(`  ✘ ${name}\n`, e); process.exitCode = 1; }
}

const SECRET = "Licorne mange trois crêpes au soleil";

console.log("Bulle Secrète — tests crypto");

await test("paramètres de dérivation", () => {
  assert.ok(C.PBKDF2_ITERATIONS >= 200000);
  assert.equal(C.FP_EMOJI.length, 64, "il faut exactement 64 emoji de vérification");
  assert.equal(new Set(C.FP_EMOJI).size, 64, "emoji de vérification en double");
  assert.equal(new Set(C.PASSPHRASE_WORDS).size, C.PASSPHRASE_WORDS.length, "mot en double dans la liste");
  assert.ok(C.PASSPHRASE_WORDS.length >= 256);
  assert.ok(C.PASSPHRASE_WORDS.every((w) => /^[a-z]+$/.test(w)), "mots : lettres simples sans accent");
});

await test("normalisation iPad ↔ Android", () => {
  const a = C.normalizeSecret("  Licorne   mange L’arc-en-ciel… ");
  const b = C.normalizeSecret("licorne mange l'arc-en-ciel...");
  assert.equal(a, b);
  // même mot avec un accent « décomposé » (NFD, e + ^) ou « précomposé » (NFC, ê)
  assert.equal(C.normalizeSecret("Cre\u0302pe"), C.normalizeSecret("cr\u00eape"));
  assert.equal(C.normalizeSecret("a b"), "a b");
});

await test("force de la phrase", () => {
  assert.equal(C.secretStrength(C.normalizeSecret("coucou")).ok, false);
  assert.equal(C.secretStrength(C.normalizeSecret("chat chat chat chat")).ok, false);
  assert.equal(C.secretStrength(C.normalizeSecret(SECRET)).ok, true);
  assert.equal(C.secretStrength(C.normalizeSecret(SECRET)).level, 3);
  const g = C.generatePassphrase(5);
  assert.equal(g.split(" ").length, 5);
  assert.equal(C.secretStrength(g).ok, true);
});

const t0 = Date.now();
const A = await C.deriveSecrets(SECRET);
const derivationMs = Date.now() - t0;
const B = await C.deriveSecrets("  licorne MANGE trois crêpes au soleil ");
const X = await C.deriveSecrets("licorne mange trois crêpes au soleil !");

await test(`dérivation déterministe et identique sur deux appareils (${derivationMs} ms)`, () => {
  assert.match(A.convId, /^[0-9a-f]{64}$/);
  assert.equal(A.convId, B.convId);
  assert.deepEqual(A.fingerprint, B.fingerprint);
  assert.equal(A.fingerprint.length, 4);
  assert.notEqual(A.convId, X.convId, "une autre phrase doit donner une autre conversation");
});

await test("la clé AES n'est pas exportable", async () => {
  assert.equal(A.key.extractable, false);
  assert.equal(A.key.algorithm.name, "AES-GCM");
  assert.equal(A.key.algorithm.length, 256);
  await assert.rejects(crypto.subtle.exportKey("raw", A.key));
});

await test("l'identifiant de conversation n'est pas un simple SHA-256 de la phrase", async () => {
  const naive = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(C.normalizeSecret(SECRET)))).toString("hex");
  assert.notEqual(A.convId, naive);
});

const payload = { t: "text", from: "dev1", name: "Apolline", at: 1, text: "Coucou 🦄💖 ça va ?" };

await test("message : aller-retour entre deux appareils", async () => {
  const aad = C.msgAad(A.convId, "docABC");
  const enc = await C.encryptPayload(A.key, payload, aad);
  assert.equal(C.fromB64(enc.iv).length, 12);
  assert.deepEqual(await C.decryptPayload(B.key, enc.iv, enc.ct, aad), payload);
});

await test("message : rien de lisible dans le chiffré", async () => {
  const enc = await C.encryptPayload(A.key, payload, C.msgAad(A.convId, "d"));
  const raw = Buffer.from(C.fromB64(enc.ct)).toString("latin1");
  for (const s of ["Apolline", "Coucou", "text", "dev1"]) assert.ok(!raw.includes(s));
  assert.ok(!enc.ct.includes(Buffer.from("Apolline").toString("base64")));
});

await test("message : IV différent à chaque envoi", async () => {
  const aad = C.msgAad(A.convId, "d");
  const e1 = await C.encryptPayload(A.key, payload, aad);
  const e2 = await C.encryptPayload(A.key, payload, aad);
  assert.notEqual(e1.iv, e2.iv);
  assert.notEqual(e1.ct, e2.ct);
});

await test("message : longueur masquée par blocs de 256 octets", async () => {
  const aad = C.msgAad(A.convId, "d");
  const short = await C.encryptPayload(A.key, { ...payload, text: "a" }, aad);
  const longer = await C.encryptPayload(A.key, { ...payload, text: "a".repeat(60) }, aad);
  assert.equal(C.fromB64(short.ct).length, C.fromB64(longer.ct).length);
  assert.equal((C.fromB64(short.ct).length - 16) % C.PAD_BLOCK, 0);
});

await test("message : refusé avec une autre phrase", async () => {
  const aad = C.msgAad(A.convId, "d");
  const enc = await C.encryptPayload(A.key, payload, aad);
  await assert.rejects(C.decryptPayload(X.key, enc.iv, enc.ct, aad));
});

await test("message : refusé s'il est copié dans un autre document (AAD)", async () => {
  const enc = await C.encryptPayload(A.key, payload, C.msgAad(A.convId, "original"));
  await assert.rejects(C.decryptPayload(A.key, enc.iv, enc.ct, C.msgAad(A.convId, "copie")));
});

await test("message : refusé s'il est modifié (intégrité GCM)", async () => {
  const aad = C.msgAad(A.convId, "d");
  const enc = await C.encryptPayload(A.key, payload, aad);
  const ct = C.fromB64(enc.ct); ct[5] ^= 1;
  await assert.rejects(C.decryptPayload(A.key, enc.iv, C.toB64(ct), aad));
});

await test("média : aller-retour, intégrité et liaison à son identifiant", async () => {
  const id = C.randomId(16);
  assert.match(id, /^[A-Za-z0-9_-]{22}$/);
  const bytes = new Uint8Array(300000).map((_, i) => (i * 31) & 255);
  const enc = await C.encryptBytes(A.key, bytes, C.mediaAad(A.convId, id));
  assert.equal(enc.length, bytes.length + 28);
  assert.deepEqual(await C.decryptBytes(B.key, enc, C.mediaAad(A.convId, id)), bytes);
  await assert.rejects(C.decryptBytes(A.key, enc, C.mediaAad(A.convId, C.randomId(16))));
  const bad = enc.slice(); bad[1000] ^= 0xff;
  await assert.rejects(C.decryptBytes(A.key, bad, C.mediaAad(A.convId, id)));
});

console.log(`\n${passed} test(s) réussi(s)${process.exitCode ? " — des tests ont échoué" : " 🎉"}`);
