import { z } from "zod";
import { isNetworkAllowed, isValidPhone, getSaspayCountry, CARD_NETWORK } from "./saspay";
import { isToolId, getTool, type ToolId } from "./tools";
import { AI_FEATURES, isAiFeature } from "./ai";

const emailSchema = z.string().trim().toLowerCase().email("Adresse email invalide").max(254);

export const passwordSchema = z
  .string()
  .min(8, "Le mot de passe doit contenir au moins 8 caractères")
  .max(128, "Mot de passe trop long")
  .regex(/[A-Za-z]/, "Le mot de passe doit contenir au moins une lettre")
  .regex(/[0-9]/, "Le mot de passe doit contenir au moins un chiffre");

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  fullName: z.string().trim().min(2, "Nom trop court").max(100, "Nom trop long"),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Mot de passe requis").max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const verifyOtpSchema = z.object({
  email: emailSchema,
  code: z.string().trim().regex(/^\d{6}$/, "Code à 6 chiffres requis"),
});

export const resendOtpSchema = z.object({ email: emailSchema });

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z.object({
  token: z.string().min(20, "Jeton invalide").max(256),
  password: passwordSchema,
});

export const googleAuthSchema = z.object({
  credential: z.string().min(20, "Jeton Google manquant"),
});

export const layoutTemplateSchema = z.enum(["none", "classique", "editorial", "minimal", "corporate"]);
export const pageFormatSchema = z.enum(["original", "A4", "A5", "A3"]);
export const docLanguageSchema = z.enum(["fr", "en", "es"]);
export const compressionLevelSchema = z.enum(["light", "balanced", "strong"]);

export const toolOptionsSchema = z.object({
  ranges: z.string().trim().max(500).optional(),
  angle: z.union([z.literal(90), z.literal(180), z.literal(270)]).optional(),
  watermarkText: z.string().trim().min(1, "Texte du filigrane requis").max(120).optional(),
  watermarkOpacity: z.number().min(0.05).max(1).optional(),
  numberingStart: z.number().int().min(1).max(100000).optional(),
  pageOrder: z.string().trim().max(1000).optional(),
  signPage: z.number().int().min(1).max(5000).optional(),
  signX: z.number().min(0).max(1).optional(),
  signY: z.number().min(0).max(1).optional(),
  signWidth: z.number().min(0.05).max(0.8).optional(),
  compressionLevel: compressionLevelSchema.default("balanced"),
  layout: layoutTemplateSchema.default("none"),
  format: pageFormatSchema.default("original"),
  language: docLanguageSchema.default("fr"),
  title: z.string().trim().max(200).optional(),
});
export type ToolOptions = z.infer<typeof toolOptionsSchema>;

/** Validation métier des options selon l'outil. Retourne la liste des erreurs (vide = valide). */
export function validateToolOptions(toolId: ToolId, options: ToolOptions): string[] {
  const errors: string[] = [];
  const tool = getTool(toolId);
  if (!tool) return ["Outil inconnu"];
  if (tool.optionFields.includes("ranges") && !options.ranges) {
    errors.push("Indiquez les pages (ex. 1-3,5).");
  }
  if (tool.optionFields.includes("angle") && !options.angle) {
    errors.push("Choisissez un angle de rotation (90, 180 ou 270).");
  }
  if (tool.optionFields.includes("watermarkText") && !options.watermarkText) {
    errors.push("Indiquez le texte du filigrane.");
  }
  if (tool.optionFields.includes("pageOrder") && !options.pageOrder) {
    errors.push("Indiquez l'ordre des pages (ex. 3,1,2).");
  }
  if (tool.optionFields.includes("signImage") && (!options.signPage || options.signPage < 1)) {
    errors.push("Indiquez la page sur laquelle apposer la signature.");
  }
  return errors;
}

export const uploadUrlSchema = z.object({
  toolId: z.string().refine(isToolId, "Outil inconnu"),
  filename: z.string().trim().min(1).max(255),
  contentType: z.string().trim().min(3).max(100),
  sizeBytes: z.number().int().positive().max(600 * 1024 * 1024),
});
export type UploadUrlInput = z.infer<typeof uploadUrlSchema>;

export const jobInputSchema = z.object({
  key: z.string().min(5).max(500),
  name: z.string().trim().min(1).max(255),
  contentType: z.string().min(3).max(100),
  size: z.number().int().positive().max(600 * 1024 * 1024),
});

export const createJobSchema = z.object({
  toolId: z.string().refine(isToolId, "Outil inconnu"),
  inputs: z.array(jobInputSchema).min(1).max(20),
  options: toolOptionsSchema,
});
export type CreateJobInput = z.infer<typeof createJobSchema>;

export const templateSettingsSchema = z.object({
  ranges: z.string().trim().max(500).optional(),
  angle: z.union([z.literal(90), z.literal(180), z.literal(270)]).optional(),
  layout: layoutTemplateSchema.optional(),
  format: pageFormatSchema.optional(),
  language: docLanguageSchema.optional(),
});

export const templateSchema = z.object({
  name: z.string().trim().min(1, "Nom requis").max(80),
  toolId: z.string().refine(isToolId, "Outil inconnu"),
  settings: templateSettingsSchema,
});
export type TemplateInput = z.infer<typeof templateSchema>;
export type TemplateSettings = z.infer<typeof templateSettingsSchema>;

export const checkoutSchema = z
  .object({
    planId: z.enum(["starter", "pro"]),
    country: z.string().trim().toUpperCase().length(2),
    network: z.string().trim().min(2).max(40),
    phone: z.string().trim().min(6).max(24),
  })
  .superRefine((value, ctx) => {
    if (!isValidPhone(value.phone)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["phone"], message: "Numéro de téléphone invalide." });
    }
    if (value.network !== CARD_NETWORK.code) {
      const country = getSaspayCountry(value.country);
      if (!country) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["country"], message: "Pays non supporté." });
      } else if (!isNetworkAllowed(value.country, value.network)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["network"], message: "Réseau indisponible pour ce pays." });
      }
    }
  });
export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const aiRunSchema = z
  .object({
    feature: z.string().refine(isAiFeature, "Fonctionnalité IA inconnue"),
    documentIds: z.array(z.string().uuid("Document invalide")).min(1).max(5),
    question: z.string().trim().max(2000).optional(),
    targetLanguage: z.string().trim().max(40).optional(),
  })
  .superRefine((value, ctx) => {
    if (!isAiFeature(value.feature)) return;
    const def = AI_FEATURES[value.feature];
    if (value.documentIds.length < def.documents.min || value.documentIds.length > def.documents.max) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["documentIds"],
        message:
          def.documents.min === def.documents.max
            ? `${def.label} nécessite exactement ${def.documents.min} document(s).`
            : `${def.label} nécessite entre ${def.documents.min} et ${def.documents.max} documents.`,
      });
    }
    if (value.feature === "chat" && (!value.question || value.question.length < 2)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["question"], message: "Posez une question." });
    }
    if (value.feature === "translate" && !value.targetLanguage) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["targetLanguage"], message: "Langue cible requise." });
    }
  });
export type AiRunInput = z.infer<typeof aiRunSchema>;

export const adminSetPlanSchema = z.object({
  plan: z.enum(["free", "starter", "pro"]),
  durationDays: z.number().int().min(1).max(3650).optional(),
});

export const adminSetRoleSchema = z.object({
  role: z.enum(["user", "admin"]),
});

export const aiChatSchema = z.object({
  question: z.string().trim().min(2).max(2000),
});

export type ApiErrorShape = { message: string | string[]; code?: string; statusCode?: number };
