import type { PublicUser } from "@pdfly/shared";
import { ApiError } from "./api";

/**
 * Authentification Supabase (mode frontend statique).
 * Activée dès que VITE_SUPABASE_URL et VITE_SUPABASE_PUBLISHABLE_KEY
 * (ou VITE_SUPABASE_ANON_KEY) sont définis au build.
 * Les clés publishable/anon sont conçues pour être exposées au navigateur.
 */

// Configuration publique Supabase (URL + clé publishable : destinées au navigateur).
// Peut être surchargée via VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY.
const DEFAULT_SUPABASE_URL = "https://vicwagpmgjbxxwsdwwdz.supabase.co";
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_pn5l6dgKIyohzeZ-ocuTUw_5ZTsj0lV";

const SUPABASE_URL = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) || DEFAULT_SUPABASE_URL)
  .trim()
  .replace(/\/+$/, "");
const SUPABASE_KEY = (
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ||
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ||
  DEFAULT_SUPABASE_PUBLISHABLE_KEY
).trim();

export const isSupabaseAuthEnabled = Boolean(SUPABASE_URL && SUPABASE_KEY);

const STORAGE_KEY = "pdfly.supabase.session";

export interface SupabaseAuthUser {
  id: string;
  email?: string | null;
  created_at?: string;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

export interface StoredSupabaseSession {
  access_token: string;
  refresh_token: string;
  /** Horodatage d'expiration (secondes UNIX). */
  expires_at: number;
  user: SupabaseAuthUser;
}

export function callbackUrl(next?: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const base = `${origin}/auth/callback`;
  if (!next || !next.startsWith("/") || next.startsWith("//")) return base;
  return `${base}?next=${encodeURIComponent(next)}`;
}

function readStoredSession(): StoredSupabaseSession | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSupabaseSession> | null;
    if (
      !parsed ||
      typeof parsed.access_token !== "string" ||
      typeof parsed.refresh_token !== "string" ||
      typeof parsed.expires_at !== "number" ||
      !parsed.user ||
      typeof parsed.user.id !== "string"
    ) {
      return null;
    }
    return parsed as StoredSupabaseSession;
  } catch {
    return null;
  }
}

export function storeSupabaseSession(session: StoredSupabaseSession): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    /* stockage indisponible : la session reste en mémoire pour l'onglet courant */
  }
}

export function clearSupabaseSession(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* rien à nettoyer */
  }
}

function mapAuthError(status: number, data: Record<string, unknown> | null): ApiError {
  const code = String(data?.error_code ?? data?.code ?? data?.error ?? `HTTP_${status}`);
  const rawMessage = String(data?.msg ?? data?.error_description ?? data?.message ?? "Authentification impossible.");
  const lower = rawMessage.toLowerCase();

  if (code === "invalid_credentials" || lower.includes("invalid login credentials")) {
    return new ApiError(401, "INVALID_CREDENTIALS", "Email ou mot de passe incorrect.");
  }
  if (code === "email_not_confirmed" || lower.includes("email not confirmed")) {
    return new ApiError(
      401,
      "EMAIL_NOT_VERIFIED",
      "Votre email n'est pas encore confirmé. Vérifiez votre boîte email et cliquez sur le lien de confirmation.",
    );
  }
  if (code === "user_already_exists" || lower.includes("already registered") || lower.includes("already been registered")) {
    return new ApiError(
      409,
      "EMAIL_ALREADY_USED",
      "Un compte existe déjà avec cette adresse email. Connectez-vous ou réinitialisez votre mot de passe.",
    );
  }
  if (code === "weak_password" || lower.includes("password should be")) {
    return new ApiError(400, "WEAK_PASSWORD", "Mot de passe trop faible. Utilisez au moins 8 caractères avec une lettre et un chiffre.");
  }
  if (code === "signup_disabled") {
    return new ApiError(403, "SIGNUP_DISABLED", "Les inscriptions sont momentanément désactivées.");
  }
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || status === 429) {
    return new ApiError(429, "RATE_LIMITED", "Trop de tentatives. Réessayez dans quelques minutes.");
  }
  if (code === "email_address_invalid" || lower.includes("unable to validate email address")) {
    return new ApiError(400, "INVALID_EMAIL", "Cette adresse email n'est pas acceptée. Utilisez une adresse email valide.");
  }
  if (code === "otp_expired" || lower.includes("expired")) {
    return new ApiError(400, "OTP_EXPIRED", "Le lien ou le code a expiré. Demandez un nouvel email de confirmation.");
  }
  return new ApiError(status || 500, code.toUpperCase(), rawMessage);
}

async function authRequest<T>(
  path: string,
  options: { method?: string; body?: unknown; accessToken?: string } = {},
): Promise<T> {
  const headers: Record<string, string> = { apikey: SUPABASE_KEY, Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.accessToken) headers.Authorization = `Bearer ${options.accessToken}`;

  let response: Response;
  try {
    response = await fetch(`${SUPABASE_URL}/auth/v1${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Impossible de joindre le service d'authentification. Vérifiez votre connexion.");
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!response.ok) {
    throw mapAuthError(response.status, (data ?? null) as Record<string, unknown> | null);
  }
  return data as T;
}

interface RawSessionResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  expires_at?: number;
  user?: SupabaseAuthUser;
}

function toStoredSession(data: RawSessionResponse): StoredSupabaseSession {
  if (!data.access_token || !data.refresh_token || !data.user) {
    throw new ApiError(500, "INVALID_SESSION", "Réponse d'authentification invalide.");
  }
  const expiresAt =
    typeof data.expires_at === "number"
      ? data.expires_at
      : Math.floor(Date.now() / 1000) + (typeof data.expires_in === "number" ? data.expires_in : 3600);
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: expiresAt,
    user: data.user,
  };
}

export function mapSupabaseUser(user: SupabaseAuthUser): PublicUser {
  const meta = user.user_metadata ?? {};
  const fullName =
    (typeof meta.full_name === "string" && meta.full_name.trim()) ||
    (typeof meta.name === "string" && meta.name.trim()) ||
    (typeof meta.display_name === "string" && meta.display_name.trim()) ||
    (user.email ?? "Utilisateur").split("@")[0] ||
    "Utilisateur";
  return {
    id: user.id,
    email: user.email ?? "",
    fullName,
    role: "user",
    emailVerified: Boolean(user.email_confirmed_at ?? user.confirmed_at),
    createdAt: user.created_at ?? new Date().toISOString(),
  };
}

export async function supabaseSignUp(input: {
  email: string;
  password: string;
  fullName: string;
}): Promise<{ session: StoredSupabaseSession | null; user: SupabaseAuthUser }> {
  const redirect = encodeURIComponent(callbackUrl());
  const data = await authRequest<RawSessionResponse | SupabaseAuthUser>(`/signup?redirect_to=${redirect}`, {
    method: "POST",
    body: {
      email: input.email,
      password: input.password,
      data: { full_name: input.fullName },
    },
  });
  const raw = data as RawSessionResponse;
  if (raw.access_token && raw.refresh_token && raw.user) {
    const session = toStoredSession(raw);
    return { session, user: session.user };
  }
  const user = data as SupabaseAuthUser;
  if (user && typeof user.id === "string") {
    return { session: null, user };
  }
  throw new ApiError(500, "SIGNUP_FAILED", "Création du compte impossible pour le moment.");
}

export async function supabaseSignIn(email: string, password: string): Promise<StoredSupabaseSession> {
  const data = await authRequest<RawSessionResponse>("/token?grant_type=password", {
    method: "POST",
    body: { email, password },
  });
  return toStoredSession(data);
}

export async function supabaseRefresh(session: StoredSupabaseSession): Promise<StoredSupabaseSession> {
  const data = await authRequest<RawSessionResponse>("/token?grant_type=refresh_token", {
    method: "POST",
    body: { refresh_token: session.refresh_token },
  });
  return toStoredSession(data);
}

export async function supabaseGetUser(accessToken: string): Promise<SupabaseAuthUser> {
  return authRequest<SupabaseAuthUser>("/user", { method: "GET", accessToken });
}

export async function supabaseLogout(accessToken: string): Promise<void> {
  try {
    await authRequest<null>("/logout", { method: "POST", accessToken });
  } catch {
    /* déconnexion locale garantie même si le réseau échoue */
  }
}

export async function supabaseVerifySignupOtp(email: string, token: string): Promise<StoredSupabaseSession> {
  const data = await authRequest<RawSessionResponse>("/verify", {
    method: "POST",
    body: { type: "signup", email, token },
  });
  return toStoredSession(data);
}

export async function supabaseVerifyTokenHash(tokenHash: string, type: string): Promise<StoredSupabaseSession> {
  const data = await authRequest<RawSessionResponse>("/verify", {
    method: "POST",
    body: { type, token_hash: tokenHash },
  });
  return toStoredSession(data);
}

export async function supabaseResendSignup(email: string): Promise<void> {
  const redirect = encodeURIComponent(callbackUrl());
  await authRequest<null>(`/resend?redirect_to=${redirect}`, {
    method: "POST",
    body: { type: "signup", email },
  });
}

export async function supabaseRecover(email: string): Promise<void> {
  const redirect = encodeURIComponent(callbackUrl("/reset-password"));
  await authRequest<null>(`/recover?redirect_to=${redirect}`, {
    method: "POST",
    body: { email },
  });
}

export async function supabaseUpdatePassword(accessToken: string, password: string): Promise<void> {
  await authRequest<SupabaseAuthUser>("/user", {
    method: "PUT",
    accessToken,
    body: { password },
  });
}

/**
 * Session initiale : relit la session locale, rafraîchit le jeton si nécessaire.
 * Retourne null si aucune session valide (sans lever d'erreur).
 */
export async function loadSupabaseSession(): Promise<StoredSupabaseSession | null> {
  if (!isSupabaseAuthEnabled) return null;
  let session = readStoredSession();
  if (!session) return null;
  const now = Math.floor(Date.now() / 1000);
  if (session.expires_at - 45 <= now) {
    try {
      session = await supabaseRefresh(session);
      storeSupabaseSession(session);
    } catch {
      clearSupabaseSession();
      return null;
    }
  }
  return session;
}
