/**
 * Catalogue des offres PDFly Flow.
 * Les prix et limites reprennent exactement ceux de l'audit de la référence :
 * FREE 0 FCFA, STARTER 1 304 FCFA / 30 jours, PRO 1 967 FCFA / 30 jours.
 */
export type PlanId = "free" | "starter" | "pro";

export interface PlanLimits {
  maxFileSizeMB: number;
  monthlyOperations: number;
  maxPagesPerFile: number;
  batch: boolean;
  workflows: boolean;
  aiCredits: number;
}

export interface PlanDefinition {
  id: PlanId;
  name: string;
  tagline: string;
  /** Prix en FCFA (XOF), entier. */
  price: number;
  currency: "XOF";
  currencyLabel: "FCFA";
  interval: string;
  popular: boolean;
  cta: string;
  features: string[];
  limits: PlanLimits;
}

export const PLANS: Record<PlanId, PlanDefinition> = {
  free: {
    id: "free",
    name: "Free",
    tagline: "Pour découvrir PDFly",
    price: 0,
    currency: "XOF",
    currencyLabel: "FCFA",
    interval: "mois",
    popular: false,
    cta: "Créer un compte gratuit",
    features: [
      "Outils PDF essentiels",
      "Fusion, division, compression",
      "Conversions de base",
      "PDFly AI en essai (résumé, analyse)",
      "Fichiers jusqu'à 25 Mo",
      "Historique de base",
    ],
    limits: {
      maxFileSizeMB: 25,
      monthlyOperations: 20,
      maxPagesPerFile: 50,
      batch: false,
      workflows: false,
      aiCredits: 5,
    },
  },
  starter: {
    id: "starter",
    name: "Starter",
    tagline: "Pour les utilisateurs réguliers",
    price: 1304,
    currency: "XOF",
    currencyLabel: "FCFA",
    interval: "30 jours",
    popular: true,
    cta: "Choisir Starter",
    features: [
      "Davantage de traitements",
      "Conversions avancées + OCR",
      "PDF Editor + PDF AI",
      "Résumés, extraction, traduction",
      "Smart Compare & Smart Rename",
      "Batch processing supérieur",
      "Workflows de base",
      "Expérience sans publicité",
    ],
    limits: {
      maxFileSizeMB: 100,
      monthlyOperations: 200,
      maxPagesPerFile: 300,
      batch: true,
      workflows: true,
      aiCredits: 100,
    },
  },
  pro: {
    id: "pro",
    name: "Pro",
    tagline: "Meilleur rapport qualité / prix",
    price: 1967,
    currency: "XOF",
    currencyLabel: "FCFA",
    interval: "30 jours",
    popular: false,
    cta: "Choisir Pro",
    features: [
      "Tous les outils avancés",
      "Traitement prioritaire",
      "Chat avec PDF multi-documents",
      "Extraction & traduction avancées",
      "Workflows illimités (quotas raisonnables)",
      "Batch avancé + signature + formulaires",
      "Cloud integrations (Drive, Dropbox, OneDrive)",
      "Stockage supérieur, aucune publicité",
    ],
    limits: {
      maxFileSizeMB: 500,
      monthlyOperations: 10000,
      maxPagesPerFile: 5000,
      batch: true,
      workflows: true,
      aiCredits: 9999,
    },
  },
};

export const PLAN_ORDER: Record<PlanId, number> = { free: 0, starter: 1, pro: 2 };

export const PAID_PLAN_IDS: Array<Exclude<PlanId, "free">> = ["starter", "pro"];

export function isPlanId(value: unknown): value is PlanId {
  return value === "free" || value === "starter" || value === "pro";
}

export function isPaidPlanId(value: unknown): value is "starter" | "pro" {
  return value === "starter" || value === "pro";
}

/** Vrai si le plan `current` couvre au moins le plan `required`. */
export function hasPlan(current: PlanId, required: PlanId): boolean {
  return PLAN_ORDER[current] >= PLAN_ORDER[required];
}

/** Durée d'un abonnement payant en jours. */
export const SUBSCRIPTION_DAYS = 30;

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

export function formatPrice(plan: Pick<PlanDefinition, "price" | "currencyLabel">): string {
  if (plan.price === 0) return `0 ${plan.currencyLabel}`;
  return `${plan.price.toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ")} ${plan.currencyLabel}`;
}

/** Convertit un entier FCFA en chaîne décimale SasPay, ex. "1304.00". */
export function amountToDecimalString(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) throw new Error("Montant invalide");
  return `${Math.round(amount)}.00`;
}
