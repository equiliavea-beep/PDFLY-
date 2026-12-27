import type { PlanId } from "./plans";

export type AiFeature = "summarize" | "extract" | "translate" | "compare" | "rename" | "chat";

export interface AiFeatureDefinition {
  id: AiFeature;
  label: string;
  description: string;
  minPlan: PlanId;
  /** Nombre de documents requis. */
  documents: { min: number; max: number };
  /** Coût en crédits IA par exécution. */
  credits: number;
}

export const AI_FEATURES: Record<AiFeature, AiFeatureDefinition> = {
  summarize: {
    id: "summarize",
    label: "Résumé & analyse",
    description: "Résume le document et met en avant les points clés.",
    minPlan: "free",
    documents: { min: 1, max: 1 },
    credits: 1,
  },
  extract: {
    id: "extract",
    label: "Extraction",
    description: "Extrait les informations clés (dates, montants, parties, obligations).",
    minPlan: "starter",
    documents: { min: 1, max: 1 },
    credits: 1,
  },
  translate: {
    id: "translate",
    label: "Traduction",
    description: "Traduit le contenu du document vers la langue cible.",
    minPlan: "starter",
    documents: { min: 1, max: 1 },
    credits: 1,
  },
  compare: {
    id: "compare",
    label: "Smart Compare",
    description: "Compare deux documents et liste les différences majeures.",
    minPlan: "starter",
    documents: { min: 2, max: 2 },
    credits: 1,
  },
  rename: {
    id: "rename",
    label: "Smart Rename",
    description: "Propose un nom de fichier clair et pertinent pour le document.",
    minPlan: "starter",
    documents: { min: 1, max: 1 },
    credits: 1,
  },
  chat: {
    id: "chat",
    label: "Chat avec PDF",
    description: "Posez une question sur un ou plusieurs documents.",
    minPlan: "pro",
    documents: { min: 1, max: 5 },
    credits: 1,
  },
};

export const AI_FEATURE_LIST: AiFeatureDefinition[] = Object.values(AI_FEATURES);

export function isAiFeature(value: unknown): value is AiFeature {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(AI_FEATURES, value);
}

export const AI_TRANSLATE_LANGUAGES = [
  { code: "fr", label: "Français" },
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
  { code: "pt", label: "Português" },
  { code: "de", label: "Deutsch" },
] as const;
