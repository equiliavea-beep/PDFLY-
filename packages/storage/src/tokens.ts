import { createHmac, randomUUID, timingSafeEqual } from "crypto";

export interface StorageTokenPayload {
  /** put = téléversement, get = téléchargement */
  t: "put" | "get";
  /** Clé objet dans le bucket privé. */
  key: string;
  /** Expiration (epoch secondes). */
  exp: number;
  /** Content-Type attendu (put). */
  ct?: string;
  /** Taille maximale en octets (put). */
  max?: number;
  /** Nom de fichier de téléchargement (get). */
  fn?: string;
  /** Utilisateur propriétaire (contrôle applicatif). */
  uid?: string;
}

const MAX_TOKEN_LENGTH = 4096;

export function signStoragePayload(secret: string, payload: StorageTokenPayload): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${signature}`;
}

export function verifyStorageToken(secret: string, token: string, nowSeconds = Math.floor(Date.now() / 1000)): StorageTokenPayload | null {
  if (!token || token.length > MAX_TOKEN_LENGTH || !secret) return null;
  const dot = token.indexOf(".");
  if (dot <= 0 || dot !== token.lastIndexOf(".")) return null;
  const body = token.slice(0, dot);
  const provided = token.slice(dot + 1);
  const expected = createHmac("sha256", secret).update(body).digest("base64url");
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as StorageTokenPayload;
    if (!payload || (payload.t !== "put" && payload.t !== "get") || typeof payload.key !== "string") return null;
    if (typeof payload.exp !== "number" || payload.exp < nowSeconds) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Clé objet privée, préfixée par l'utilisateur : users/{userId}/{uuid}/{filename}. */
export function buildUserObjectKey(userId: string, filename: string, prefix = "src"): string {
  const safe = filename
    .normalize("NFKD")
    .replace(/[^\w.\- ]+/g, "")
    .replace(/\s+/g, "_")
    .replace(/^\.+/, "")
    .slice(-80);
  const ext = /\.(pdf|png|jpe?g)$/i.test(safe) ? safe.slice(safe.lastIndexOf(".")) : "";
  const base = safe.replace(/\.(pdf|png|jpe?g)$/i, "").slice(0, 60) || "fichier";
  return `users/${userId}/${prefix}/${randomUUID()}/${base}${ext}`;
}

export function userOwnsKey(userId: string, key: string): boolean {
  if (!/^users\/[0-9a-f-]{36}\/[a-z]+\/[0-9a-f-]{36}\/[A-Za-z0-9._-]+$/.test(key)) return false;
  return key.startsWith(`users/${userId}/`);
}

export function sanitizeDownloadFilename(filename: string): string {
  return (filename || "document.pdf").replace(/[\r\n"\\/]/g, "_").slice(0, 150);
}
