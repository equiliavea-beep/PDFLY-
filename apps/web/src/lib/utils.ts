import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatDate(value: string | Date | null | undefined, options?: Intl.DateTimeFormatOptions): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("fr-FR", options ?? { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatFcfa(amount: number | string): string {
  const value = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(value)) return "—";
  return `${Math.round(value).toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ")} FCFA`;
}

export function formatMoney(amount: number | string, currency: string): string {
  const value = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(value)) return "—";
  if (currency === "XOF") return formatFcfa(value);
  try {
    return new Intl.NumberFormat("fr-FR", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

export function formatPercent(value: number): string {
  return `${Math.round(value)} %`;
}

export function initials(name: string | undefined | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0]![0]! + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function humanAction(action: string): string {
  const map: Record<string, string> = {
    "auth.registered": "Inscription",
    "auth.login": "Connexion",
    "auth.logout": "Déconnexion",
    "auth.email_verified": "Email vérifié",
    "auth.password_reset_requested": "Demande de réinitialisation",
    "auth.password_reset": "Mot de passe réinitialisé",
    "auth.google_login": "Connexion Google",
    "document.created": "Traitement lancé",
    "document.completed": "Document traité",
    "document.failed": "Échec de traitement",
    "document.deleted": "Document supprimé",
    "payment.initiated": "Paiement initié",
    "payment.success": "Paiement confirmé",
    "payment.failed": "Paiement échoué",
    "payment.cancelled": "Paiement annulé",
    "subscription.activated": "Abonnement activé",
    "template.created": "Modèle créé",
    "template.updated": "Modèle modifié",
    "template.deleted": "Modèle supprimé",
    "ai.used": "PDFly AI utilisé",
    "admin.plan_changed": "Plan modifié (admin)",
    "admin.role_changed": "Rôle modifié (admin)",
    "admin.export": "Export CSV",
  };
  return map[action] ?? action;
}

export const STATUS_LABELS: Record<string, string> = {
  pending: "En attente",
  processing: "En cours",
  completed: "Terminé",
  failed: "Échoué",
  success: "Réussi",
  cancelled: "Annulé",
  active: "Actif",
  expired: "Expiré",
};
