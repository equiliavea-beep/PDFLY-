import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { buildEntitlementSummary, type EntitlementSummary, type PublicUser } from "@pdfly/shared";
import { ApiError, api, getAccessToken, refreshAccessToken, setAccessToken, type AuthSessionResponse, type MeResponse, type RegisterResponse } from "./api";
import {
  clearSupabaseSession,
  isSupabaseAuthEnabled,
  loadSupabaseSession,
  mapSupabaseUser,
  storeSupabaseSession,
  supabaseGetUser,
  supabaseLogout,
  supabaseRecover,
  supabaseRefresh,
  supabaseResendSignup,
  supabaseUpdatePassword,
  supabaseSignIn,
  supabaseSignUp,
  supabaseVerifySignupOtp,
  supabaseVerifyTokenHash,
  type StoredSupabaseSession,
} from "./supabaseAuth";

interface AuthContextValue {
  user: PublicUser | null;
  entitlements: EntitlementSummary | null;
  /** Vrai tant que la session initiale (refresh cookie) n'a pas été vérifiée. */
  loading: boolean;
  login: (email: string, password: string) => Promise<PublicUser>;
  register: (input: { email: string; password: string; fullName: string }) => Promise<RegisterResponse>;
  verifyOtp: (email: string, code: string) => Promise<PublicUser>;
  resendVerification: (email: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  loginWithGoogle: (credential: string) => Promise<PublicUser>;
  /** Finalise une connexion par lien email Supabase (/auth/callback). Retourne le chemin `next`. */
  completeSupabaseCallback: () => Promise<string>;
  logout: () => Promise<void>;
  /** Recharge l'utilisateur et ses droits/quota depuis le serveur. */
  reload: () => Promise<MeResponse | null>;
  setEntitlements: (summary: EntitlementSummary) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Droits par défaut du plan Free (affichage) quand l'API n'est pas déployée. */
function freeEntitlements(): EntitlementSummary {
  return buildEntitlementSummary("free", null, { operationsThisMonth: 0, aiCreditsUsedThisMonth: 0 });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [entitlements, setEntitlementsState] = useState<EntitlementSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const applySupabaseSession = useCallback((session: StoredSupabaseSession) => {
    storeSupabaseSession(session);
    setAccessToken(session.access_token);
    setUser(mapSupabaseUser(session.user));
    setEntitlementsState(freeEntitlements());
  }, []);

  const loadMe = useCallback(async (): Promise<MeResponse | null> => {
    try {
      const me = await api.get<MeResponse>("/auth/me");
      setUser(me.user);
      setEntitlementsState(me.entitlements);
      return me;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    // Si Supabase redirige un lien email vers la racine du site (Site URL),
    // on route les jetons vers /auth/callback qui sait finaliser la session.
    if (
      isSupabaseAuthEnabled &&
      window.location.pathname !== "/auth/callback" &&
      (window.location.hash.includes("access_token=") ||
        window.location.hash.includes("error_description=") ||
        new URLSearchParams(window.location.search).has("token_hash"))
    ) {
      window.location.replace(
        `/auth/callback${window.location.search}${window.location.hash}`,
      );
      return;
    }
    (async () => {
      try {
        if (isSupabaseAuthEnabled) {
          const session = await loadSupabaseSession();
          if (session && !cancelled) {
            setAccessToken(session.access_token);
            setUser(mapSupabaseUser(session.user));
            setEntitlementsState(freeEntitlements());
          }
          return;
        }
        const refreshed = await refreshAccessToken();
        if (refreshed && !cancelled) {
          await loadMe();
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadMe]);

  const login = useCallback(
    async (email: string, password: string) => {
      if (isSupabaseAuthEnabled) {
        const session = await supabaseSignIn(email, password);
        applySupabaseSession(session);
        return mapSupabaseUser(session.user);
      }
      const session = await api.post<AuthSessionResponse>("/auth/login", { email, password }, { skipAuth: true });
      setAccessToken(session.accessToken);
      await loadMe();
      return session.user;
    },
    [applySupabaseSession, loadMe],
  );

  const register = useCallback(
    async (input: { email: string; password: string; fullName: string }) => {
      if (isSupabaseAuthEnabled) {
        const { session } = await supabaseSignUp(input);
        if (session) {
          applySupabaseSession(session);
          return { requiresVerification: false, email: input.email, autoConfirmed: true };
        }
        return { requiresVerification: true, email: input.email };
      }
      return api.post<RegisterResponse>("/auth/register", input, { skipAuth: true });
    },
    [applySupabaseSession],
  );

  const verifyOtp = useCallback(
    async (email: string, code: string) => {
      if (isSupabaseAuthEnabled) {
        const session = await supabaseVerifySignupOtp(email, code);
        applySupabaseSession(session);
        return mapSupabaseUser(session.user);
      }
      const session = await api.post<AuthSessionResponse>("/auth/verify-otp", { email, code }, { skipAuth: true });
      setAccessToken(session.accessToken);
      await loadMe();
      return session.user;
    },
    [applySupabaseSession, loadMe],
  );

  const resendVerification = useCallback(async (email: string) => {
    if (isSupabaseAuthEnabled) {
      await supabaseResendSignup(email);
      return;
    }
    await api.post("/auth/resend-otp", { email });
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    if (isSupabaseAuthEnabled) {
      await supabaseRecover(email);
      return;
    }
    await api.post("/auth/forgot-password", { email });
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    if (isSupabaseAuthEnabled) {
      const session = await loadSupabaseSession();
      if (!session) {
        throw new ApiError(401, "SESSION_REQUIRED", "Lien de réinitialisation expiré. Demandez un nouveau lien.");
      }
      await supabaseUpdatePassword(session.access_token, password);
      return;
    }
    const token = new URLSearchParams(window.location.search).get("token") ?? "";
    await api.post("/auth/reset-password", { token, password });
  }, []);

  const loginWithGoogle = useCallback(
    async (credential: string) => {
      if (isSupabaseAuthEnabled) {
        throw new ApiError(503, "GOOGLE_NOT_CONFIGURED", "La connexion Google n'est pas activée sur ce déploiement.");
      }
      const session = await api.post<AuthSessionResponse>("/auth/google", { credential }, { skipAuth: true });
      setAccessToken(session.accessToken);
      await loadMe();
      return session.user;
    },
    [loadMe],
  );

  const completeSupabaseCallback = useCallback(async (): Promise<string> => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const search = new URLSearchParams(window.location.search);
    const next = search.get("next") ?? "/dashboard";

    if (!isSupabaseAuthEnabled) {
      throw new ApiError(400, "SUPABASE_DISABLED", "L'authentification Supabase n'est pas configurée sur ce déploiement.");
    }

    const errorDescription = hash.get("error_description") ?? search.get("error_description");
    if (errorDescription) {
      throw new ApiError(400, "AUTH_CALLBACK_ERROR", errorDescription);
    }

    const accessToken = hash.get("access_token");
    const refreshToken = hash.get("refresh_token");
    if (accessToken && refreshToken) {
      const expiresIn = Number(hash.get("expires_in") ?? 3600);
      const authUser = await supabaseGetUser(accessToken);
      applySupabaseSession({
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_at: Math.floor(Date.now() / 1000) + expiresIn,
        user: authUser,
      });
      return next;
    }

    const tokenHash = search.get("token_hash");
    const type = search.get("type") ?? "signup";
    if (tokenHash) {
      const session = await supabaseVerifyTokenHash(tokenHash, type);
      applySupabaseSession(session);
      return next;
    }

    // Lien code PKCE (?code=...) : échange via /token?grant_type=pkce non requis par défaut.
    const code = search.get("code");
    if (code) {
      throw new ApiError(400, "UNSUPPORTED_CALLBACK", "Lien de confirmation non pris en charge. Demandez un nouvel email.");
    }

    throw new ApiError(400, "MISSING_TOKEN", "Lien de confirmation incomplet ou déjà utilisé.");
  }, [applySupabaseSession]);

  const logout = useCallback(async () => {
    if (isSupabaseAuthEnabled) {
      const session = await loadSupabaseSession();
      if (session) await supabaseLogout(session.access_token);
      clearSupabaseSession();
      setAccessToken(null);
      setUser(null);
      setEntitlementsState(null);
      return;
    }
    try {
      await api.post("/auth/logout", undefined, { skipAuth: false });
    } catch {
      /* on nettoie quand même la session locale */
    }
    setAccessToken(null);
    setUser(null);
    setEntitlementsState(null);
  }, []);

  const reload = useCallback(async () => {
    if (isSupabaseAuthEnabled) {
      const session = await loadSupabaseSession();
      if (!session) return null;
      // Vérifie que le jeton est toujours accepté et rafraîchit le profil.
      let fresh: StoredSupabaseSession | null = session;
      try {
        const authUser = await supabaseGetUser(session.access_token);
        fresh = { ...session, user: authUser };
      } catch {
        try {
          fresh = await supabaseRefresh(session);
        } catch {
          fresh = null;
        }
      }
      if (!fresh) {
        clearSupabaseSession();
        setUser(null);
        setEntitlementsState(null);
        return null;
      }
      applySupabaseSession(fresh);
      const summary = freeEntitlements();
      return { user: mapSupabaseUser(fresh.user), entitlements: summary };
    }
    if (!getAccessToken()) return null;
    return loadMe();
  }, [applySupabaseSession, loadMe]);

  const setEntitlements = useCallback((summary: EntitlementSummary) => setEntitlementsState(summary), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      entitlements,
      loading,
      login,
      register,
      verifyOtp,
      resendVerification,
      requestPasswordReset,
      updatePassword,
      loginWithGoogle,
      completeSupabaseCallback,
      logout,
      reload,
      setEntitlements,
    }),
    [
      user,
      entitlements,
      loading,
      login,
      register,
      verifyOtp,
      resendVerification,
      requestPasswordReset,
      updatePassword,
      loginWithGoogle,
      completeSupabaseCallback,
      logout,
      reload,
      setEntitlements,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth doit être utilisé dans AuthProvider.");
  return context;
}
