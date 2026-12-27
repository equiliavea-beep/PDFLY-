#!/usr/bin/env node
/**
 * Génère des secrets aléatoires cryptographiquement sûrs pour le fichier .env.
 * Usage : node scripts/generate-secrets.mjs
 * N'écrit aucun fichier : affiche uniquement les valeurs à coller dans .env.
 */
import { randomBytes } from "node:crypto";

const secret = (bytes) => randomBytes(bytes).toString("hex");

console.log("# PDFly Flow — secrets générés localement (à coller dans .env, ne pas committer)");
console.log(`JWT_ACCESS_SECRET=${secret(48)}`);
console.log(`JWT_REFRESH_SECRET=${secret(48)}`);
console.log(`STORAGE_SIGNING_SECRET=${secret(32)}`);
console.log(`POSTGRES_PASSWORD=${secret(18)}`);
console.log(`MINIO_ROOT_PASSWORD=${secret(18)}`);
console.log("");
console.log("# Rappel : SASPAY_API_KEY et SASPAY_WEBHOOK_SECRET se copient depuis votre tableau de bord SasPay.");
console.log("# Pour le mot de passe administrateur initial, utilisez un gestionnaire de mots de passe (min. 12 caractères).");
