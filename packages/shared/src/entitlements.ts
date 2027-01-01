import { PLANS, hasPlan, type PlanId, type PlanLimits } from "./plans";

export type SubscriptionStatus = "active" | "expired" | "cancelled";

export interface SubscriptionSnapshot {
  plan: PlanId;
  status: SubscriptionStatus;
  expiresAt: Date | string | null;
}

/**
 * Détermine le plan effectif à partir de l'abonnement le plus récent.
 * Règle audit : dernier abonnement `active` non expiré, sinon `free`.
 */
export function resolveEffectivePlan(
  latestSubscription: SubscriptionSnapshot | null | undefined,
  now: Date = new Date(),
): { plan: PlanId; expiresAt: Date | null } {
  if (!latestSubscription || latestSubscription.status !== "active") {
    return { plan: "free", expiresAt: null };
  }
  const expiresAt = latestSubscription.expiresAt ? new Date(latestSubscription.expiresAt) : null;
  if (expiresAt && expiresAt.getTime() <= now.getTime()) {
    return { plan: "free", expiresAt: null };
  }
  if (latestSubscription.plan === "free") {
    return { plan: "free", expiresAt: null };
  }
  return { plan: latestSubscription.plan, expiresAt };
}

export interface UsageSnapshot {
  operationsThisMonth: number;
  aiCreditsUsedThisMonth: number;
}

export interface EntitlementSummary {
  plan: PlanId;
  planName: string;
  expiresAt: string | null;
  limits: PlanLimits;
  usage: {
    operationsThisMonth: number;
    operationsRemaining: number;
    aiCreditsUsedThisMonth: number;
    aiCreditsRemaining: number;
  };
}

export function buildEntitlementSummary(
  plan: PlanId,
  expiresAt: Date | null,
  usage: UsageSnapshot,
): EntitlementSummary {
  const def = PLANS[plan];
  const limits = def.limits;
  return {
    plan,
    planName: def.name,
    expiresAt: expiresAt ? expiresAt.toISOString() : null,
    limits,
    usage: {
      operationsThisMonth: usage.operationsThisMonth,
      operationsRemaining: Math.max(0, limits.monthlyOperations - usage.operationsThisMonth),
      aiCreditsUsedThisMonth: usage.aiCreditsUsedThisMonth,
      aiCreditsRemaining: Math.max(0, limits.aiCredits - usage.aiCreditsUsedThisMonth),
    },
  };
}

export type AccessDenialCode =
  | "TOOL_NOT_FOUND"
  | "TOOL_NOT_IMPLEMENTED"
  | "PLAN_REQUIRED"
  | "FILE_TOO_LARGE"
  | "TOO_MANY_PAGES"
  | "QUOTA_EXCEEDED"
  | "AI_CREDITS_EXCEEDED";

export interface AccessDecision {
  allowed: boolean;
  code?: AccessDenialCode;
  message?: string;
}

export function checkToolPlan(toolPlan: PlanId, toolName: string, userPlan: PlanId): AccessDecision {
  if (!hasPlan(userPlan, toolPlan)) {
    const required = PLANS[toolPlan].name;
    return {
      allowed: false,
      code: "PLAN_REQUIRED",
      message: `L'outil « ${toolName} » nécessite le plan ${required}.`,
    };
  }
  return { allowed: true };
}

export function checkFileSize(sizeBytes: number, limits: PlanLimits): AccessDecision {
  const maxBytes = limits.maxFileSizeMB * 1024 * 1024;
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { allowed: false, code: "FILE_TOO_LARGE", message: "Taille de fichier invalide." };
  }
  if (sizeBytes > maxBytes) {
    return {
      allowed: false,
      code: "FILE_TOO_LARGE",
      message: `Fichier trop volumineux : ${limits.maxFileSizeMB} Mo maximum avec votre plan.`,
    };
  }
  return { allowed: true };
}

export function checkPageLimit(pageCount: number, limits: PlanLimits): AccessDecision {
  if (pageCount > limits.maxPagesPerFile) {
    return {
      allowed: false,
      code: "TOO_MANY_PAGES",
      message: `Trop de pages : ${limits.maxPagesPerFile} pages maximum par fichier avec votre plan.`,
    };
  }
  return { allowed: true };
}

export function checkMonthlyOperations(used: number, limits: PlanLimits): AccessDecision {
  if (used >= limits.monthlyOperations) {
    return {
      allowed: false,
      code: "QUOTA_EXCEEDED",
      message: `Quota de traitements atteint (${limits.monthlyOperations} traitements inclus). Passez à un plan supérieur ou attendez le renouvellement de votre période.`,
    };
  }
  return { allowed: true };
}

export function checkAiCredits(used: number, credits: number, limits: PlanLimits): AccessDecision {
  if (used + credits > limits.aiCredits) {
    return {
      allowed: false,
      code: "AI_CREDITS_EXCEEDED",
      message: `Crédits PDFly AI épuisés (${limits.aiCredits} crédits par mois avec votre plan).`,
    };
  }
  return { allowed: true };
}

/** Bornes du mois calendaire courant (UTC), comme la référence. */
export function startOfMonth(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
}

export function startOfDay(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
}
