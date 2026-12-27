import { describe, expect, it } from "vitest";
import {
  AI_FEATURES,
  AI_FEATURE_LIST,
  PLANS,
  PLAN_ORDER,
  SUBSCRIPTION_DAYS,
  addDays,
  amountToDecimalString,
  buildEntitlementSummary,
  checkAiCredits,
  checkFileSize,
  checkMonthlyOperations,
  checkPageLimit,
  checkToolPlan,
  formatPrice,
  hasPlan,
  isAiFeature,
  isNetworkAllowed,
  isPaidPlanId,
  isPlanId,
  isValidPhone,
  resolveEffectivePlan,
  startOfMonth,
  type PlanId,
} from "@pdfly/shared";

describe("catalogue des offres (fidèle à la référence)", () => {
  it("conserve exactement les prix et durées", () => {
    expect(PLANS.free.price).toBe(0);
    expect(PLANS.starter.price).toBe(1304);
    expect(PLANS.pro.price).toBe(1967);
    expect(PLANS.starter.currency).toBe("XOF");
    expect(PLANS.pro.currency).toBe("XOF");
    expect(PLANS.starter.currencyLabel).toBe("FCFA");
    expect(SUBSCRIPTION_DAYS).toBe(30);
    expect(PLAN_ORDER).toEqual({ free: 0, starter: 1, pro: 2 });
  });

  it("conserve exactement les limites des plans", () => {
    expect(PLANS.free.limits).toEqual({
      maxFileSizeMB: 25,
      monthlyOperations: 20,
      maxPagesPerFile: 50,
      batch: false,
      workflows: false,
      aiCredits: 5,
    });
    expect(PLANS.starter.limits).toEqual({
      maxFileSizeMB: 100,
      monthlyOperations: 200,
      maxPagesPerFile: 300,
      batch: true,
      workflows: true,
      aiCredits: 100,
    });
    expect(PLANS.pro.limits).toEqual({
      maxFileSizeMB: 500,
      monthlyOperations: 10000,
      maxPagesPerFile: 5000,
      batch: true,
      workflows: true,
      aiCredits: 9999,
    });
  });

  it("formate les prix et montants SasPay", () => {
    expect(formatPrice(PLANS.free)).toBe("0 FCFA");
    expect(formatPrice(PLANS.starter)).toMatch(/^1\s?304 FCFA$/);
    expect(formatPrice(PLANS.pro)).toMatch(/^1\s?967 FCFA$/);
    expect(amountToDecimalString(1304)).toBe("1304.00");
    expect(amountToDecimalString(1967)).toBe("1967.00");
    expect(amountToDecimalString(0)).toBe("0.00");
    expect(() => amountToDecimalString(-1)).toThrow();
    expect(() => amountToDecimalString(Number.NaN)).toThrow();
  });

  it("reconnaît les identifiants de plan", () => {
    expect(isPlanId("free")).toBe(true);
    expect(isPlanId("starter")).toBe(true);
    expect(isPlanId("pro")).toBe(true);
    expect(isPlanId("enterprise")).toBe(false);
    expect(isPaidPlanId("starter")).toBe(true);
    expect(isPaidPlanId("pro")).toBe(true);
    expect(isPaidPlanId("free")).toBe(false);
    expect(isPaidPlanId("gold")).toBe(false);
  });
});

describe("hasPlan", () => {
  it("compare la hiérarchie des plans", () => {
    expect(hasPlan("free", "free")).toBe(true);
    expect(hasPlan("starter", "free")).toBe(true);
    expect(hasPlan("pro", "starter")).toBe(true);
    expect(hasPlan("starter", "pro")).toBe(false);
    expect(hasPlan("free", "starter")).toBe(false);
  });
});

describe("resolveEffectivePlan", () => {
  const now = new Date("2026-12-18T12:00:00.000Z");
  const future = addDays(now, 10);
  const past = addDays(now, -1);

  it("retourne free sans abonnement", () => {
    expect(resolveEffectivePlan(null, now)).toEqual({ plan: "free", expiresAt: null });
    expect(resolveEffectivePlan(undefined, now)).toEqual({ plan: "free", expiresAt: null });
  });

  it("retourne le plan d'un abonnement actif non expiré", () => {
    const resolved = resolveEffectivePlan({ plan: "pro", status: "active", expiresAt: future.toISOString() }, now);
    expect(resolved.plan).toBe("pro");
    expect(resolved.expiresAt?.toISOString()).toBe(future.toISOString());
  });

  it("fait expirer automatiquement un abonnement échu", () => {
    expect(resolveEffectivePlan({ plan: "starter", status: "active", expiresAt: past }, now)).toEqual({ plan: "free", expiresAt: null });
    expect(resolveEffectivePlan({ plan: "starter", status: "active", expiresAt: now }, now)).toEqual({ plan: "free", expiresAt: null });
  });

  it("ignore les abonnements expirés ou annulés", () => {
    expect(resolveEffectivePlan({ plan: "pro", status: "expired", expiresAt: future }, now)).toEqual({ plan: "free", expiresAt: null });
    expect(resolveEffectivePlan({ plan: "pro", status: "cancelled", expiresAt: future }, now)).toEqual({ plan: "free", expiresAt: null });
  });

  it("normalise un abonnement free", () => {
    expect(resolveEffectivePlan({ plan: "free", status: "active", expiresAt: null }, now)).toEqual({ plan: "free", expiresAt: null });
  });
});

describe("buildEntitlementSummary", () => {
  it("calcule les quotas restants sans valeur négative", () => {
    const summary = buildEntitlementSummary("starter", new Date("2027-01-17T12:00:00.000Z"), {
      operationsThisMonth: 12,
      aiCreditsUsedThisMonth: 100,
    });
    expect(summary.plan).toBe("starter");
    expect(summary.planName).toBe("Starter");
    expect(summary.expiresAt).toBe("2027-01-17T12:00:00.000Z");
    expect(summary.limits.maxFileSizeMB).toBe(100);
    expect(summary.usage).toEqual({
      operationsThisMonth: 12,
      operationsRemaining: 188,
      aiCreditsUsedThisMonth: 100,
      aiCreditsRemaining: 0,
    });
  });

  it("retourne null pour expiresAt si free", () => {
    const summary = buildEntitlementSummary("free", null, { operationsThisMonth: 0, aiCreditsUsedThisMonth: 0 });
    expect(summary.expiresAt).toBeNull();
    expect(summary.usage.operationsRemaining).toBe(20);
    expect(summary.usage.aiCreditsRemaining).toBe(5);
  });
});

describe("contrôles d'accès serveur", () => {
  it("checkToolPlan refuse un plan insuffisant", () => {
    expect(checkToolPlan("starter", "Filigrane", "free")).toMatchObject({ allowed: false, code: "PLAN_REQUIRED" });
    expect(checkToolPlan("starter", "Filigrane", "free").message).toContain("Starter");
    expect(checkToolPlan("starter", "Filigrane", "starter")).toEqual({ allowed: true });
    expect(checkToolPlan("starter", "Filigrane", "pro")).toEqual({ allowed: true });
  });

  it("checkFileSize applique la limite du plan en octets", () => {
    const free = PLANS.free.limits;
    expect(checkFileSize(25 * 1024 * 1024, free)).toEqual({ allowed: true });
    expect(checkFileSize(25 * 1024 * 1024 + 1, free)).toMatchObject({ allowed: false, code: "FILE_TOO_LARGE" });
    expect(checkFileSize(0, free)).toMatchObject({ allowed: false, code: "FILE_TOO_LARGE" });
    expect(checkFileSize(-5, free)).toMatchObject({ allowed: false, code: "FILE_TOO_LARGE" });
    expect(checkFileSize(Number.NaN, free)).toMatchObject({ allowed: false, code: "FILE_TOO_LARGE" });
  });

  it("checkPageLimit refuse au-delà du maximum", () => {
    expect(checkPageLimit(50, PLANS.free.limits)).toEqual({ allowed: true });
    expect(checkPageLimit(51, PLANS.free.limits)).toMatchObject({ allowed: false, code: "TOO_MANY_PAGES" });
    expect(checkPageLimit(5000, PLANS.pro.limits)).toEqual({ allowed: true });
    expect(checkPageLimit(5001, PLANS.pro.limits)).toMatchObject({ allowed: false, code: "TOO_MANY_PAGES" });
  });

  it("checkMonthlyOperations bloque une fois le quota atteint", () => {
    const free = PLANS.free.limits;
    expect(checkMonthlyOperations(19, free)).toEqual({ allowed: true });
    expect(checkMonthlyOperations(20, free)).toMatchObject({ allowed: false, code: "QUOTA_EXCEEDED" });
    expect(checkMonthlyOperations(21, free)).toMatchObject({ allowed: false, code: "QUOTA_EXCEEDED" });
  });

  it("checkAiCredits tient compte du coût de la requête", () => {
    const free = PLANS.free.limits;
    expect(checkAiCredits(0, 1, free)).toEqual({ allowed: true });
    expect(checkAiCredits(4, 1, free)).toEqual({ allowed: true });
    expect(checkAiCredits(5, 1, free)).toMatchObject({ allowed: false, code: "AI_CREDITS_EXCEEDED" });
  });
});

describe("dates et mois calendaire UTC", () => {
  it("startOfMonth retourne le premier jour du mois UTC", () => {
    const d = new Date("2026-12-31T23:59:59.000Z");
    expect(startOfMonth(d).toISOString()).toBe("2026-12-01T00:00:00.000Z");
    const jan = new Date("2026-01-01T00:00:00.000Z");
    expect(startOfMonth(jan).toISOString()).toBe("2026-01-01T00:00:00.000Z");
  });

  it("addDays ajoute des jours sans muter la date source", () => {
    const d = new Date("2026-12-18T10:00:00.000Z");
    expect(addDays(d, 30).toISOString()).toBe("2027-01-17T10:00:00.000Z");
    expect(d.toISOString()).toBe("2026-12-18T10:00:00.000Z");
  });
});

describe("catalogue SasPay", () => {
  it("valide les couples pays/réseau", () => {
    expect(isNetworkAllowed("CI", "wave_ci")).toBe(true);
    expect(isNetworkAllowed("SN", "orange_sn")).toBe(true);
    expect(isNetworkAllowed("CI", "orange_sn")).toBe(false);
    expect(isNetworkAllowed("XX", "wave_ci")).toBe(false);
    expect(isNetworkAllowed("CI", "card")).toBe(true);
    expect(isNetworkAllowed("XX", "card")).toBe(true);
  });

  it("valide les numéros de téléphone au format SasPay", () => {
    expect(isValidPhone("+2250701020304")).toBe(true);
    expect(isValidPhone("0701020304")).toBe(true);
    expect(isValidPhone("+225 07 01 02 03 04")).toBe(true);
    expect(isValidPhone("12345")).toBe(false);
    expect(isValidPhone("abc123456")).toBe(false);
    expect(isValidPhone("")).toBe(false);
  });
});

describe("catalogue PDFly AI", () => {
  it("définit les fonctionnalités et leurs plans", () => {
    expect(AI_FEATURE_LIST.map((f) => f.id).sort()).toEqual(["chat", "compare", "extract", "rename", "summarize", "translate"]);
    expect(AI_FEATURES.summarize.minPlan).toBe("free");
    expect(AI_FEATURES.extract.minPlan).toBe("starter");
    expect(AI_FEATURES.compare.documents).toEqual({ min: 2, max: 2 });
    expect(AI_FEATURES.chat.minPlan).toBe("pro");
    expect(AI_FEATURES.chat.documents).toEqual({ min: 1, max: 5 });
    for (const feature of AI_FEATURE_LIST) expect(feature.credits).toBe(1);
  });

  it("isAiFeature filtre les valeurs inconnues", () => {
    for (const id of Object.keys(AI_FEATURES)) expect(isAiFeature(id)).toBe(true);
    expect(isAiFeature("ocr")).toBe(false);
    expect(isAiFeature("__proto__")).toBe(false);
    expect(isAiFeature(42)).toBe(false);
  });
});

// Vérifie que les plans utilisés dans les tests sont bien des PlanId valides.
const planIds: PlanId[] = ["free", "starter", "pro"];
it("expose les trois plans attendus", () => {
  expect(planIds.every(isPlanId)).toBe(true);
});
