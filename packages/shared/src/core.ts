/** Types et utilitaires partagés, sûrs côté navigateur comme côté serveur. */

/** Formate une taille en octets (o / Ko / Mo / Go), comme la référence. */
export function formatBytes(bytes: number | null | undefined): string {
  const n = Number(bytes ?? 0);
  if (!Number.isFinite(n) || n <= 0) return "0 o";
  const units = ["o", "Ko", "Mo", "Go"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  const value = n / Math.pow(1024, i);
  return `${value.toFixed(i === 0 ? 0 : value >= 10 ? 1 : 2).replace(".", ",")} ${units[i]}`;
}

export const ROLE = { USER: "user", ADMIN: "admin" } as const;
export type Role = (typeof ROLE)[keyof typeof ROLE];

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  emailVerified: boolean;
  createdAt: string;
}

export type DocumentStatus = "pending" | "processing" | "completed" | "failed";
export type PaymentStatus = "pending" | "success" | "failed" | "cancelled";
