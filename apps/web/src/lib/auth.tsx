import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { EntitlementSummary, PublicUser } from "@pdfly/shared";
import { api, getAccessToken, refreshAccessToken, setAccessToken, type AuthSessionResponse, type MeResponse, type RegisterResponse } from "./api";

interface AuthContextValue {
  user: PublicUser | null;
  entitlements: EntitlementSummary | null;
  /** Vrai tant que la session initiale (refresh cookie) n'a pas été vérifiée. */
  loading: boolean;
  login: (email: string, password: string) => Promise<PublicUser>;
  register: (input: { email: string; password: string; fullName: string }) => Promise<RegisterResponse>;
  verifyOtp: (email: string, code: string) => Promise<PublicUser>;
  loginWithGoogle: (credential: string) => Promise<PublicUser>;
  logout: () => Promise<void>;
  /** Recharge l'utilisateur et ses droits/quota depuis le serveur. */
  reload: () => Promise<MeResponse | null>;
  setEntitlements: (summary: EntitlementSummary) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [entitlements, setEntitlementsState] = useState<EntitlementSummary | null>(null);
  const [loading, setLoading] = useState(true);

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
    (async () => {
      try {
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
      const session = await api.post<AuthSessionResponse>("/auth/login", { email, password }, { skipAuth: true });
      setAccessToken(session.accessToken);
      await loadMe();
      return session.user;
    },
    [loadMe],
  );

  const register = useCallback(async (input: { email: string; password: string; fullName: string }) => {
    return api.post<RegisterResponse>("/auth/register", input, { skipAuth: true });
  }, []);

  const verifyOtp = useCallback(
    async (email: string, code: string) => {
      const session = await api.post<AuthSessionResponse>("/auth/verify-otp", { email, code }, { skipAuth: true });
      setAccessToken(session.accessToken);
      await loadMe();
      return session.user;
    },
    [loadMe],
  );

  const loginWithGoogle = useCallback(
    async (credential: string) => {
      const session = await api.post<AuthSessionResponse>("/auth/google", { credential }, { skipAuth: true });
      setAccessToken(session.accessToken);
      await loadMe();
      return session.user;
    },
    [loadMe],
  );

  const logout = useCallback(async () => {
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
    if (!getAccessToken()) return null;
    return loadMe();
  }, [loadMe]);

  const setEntitlements = useCallback((summary: EntitlementSummary) => setEntitlementsState(summary), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      entitlements,
      loading,
      login,
      register,
      verifyOtp,
      loginWithGoogle,
      logout,
      reload,
      setEntitlements,
    }),
    [user, entitlements, loading, login, register, verifyOtp, loginWithGoogle, logout, reload, setEntitlements],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth doit être utilisé dans AuthProvider.");
  return context;
}
