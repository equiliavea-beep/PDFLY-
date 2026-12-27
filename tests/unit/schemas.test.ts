import { describe, expect, it } from "vitest";
import {
  adminSetPlanSchema,
  adminSetRoleSchema,
  aiRunSchema,
  checkoutSchema,
  createJobSchema,
  registerSchema,
  templateSchema,
  toolOptionsSchema,
  validateToolOptions,
} from "@pdfly/shared";
import { TOOLS } from "@pdfly/shared";

const UUID = "11111111-1111-4111-8111-111111111111";
const UUID2 = "22222222-2222-4222-8222-222222222222";

describe("validateToolOptions", () => {
  const base = toolOptionsSchema.parse({});

  it("exige les pages pour split et delete-pages", () => {
    expect(validateToolOptions("split", base)).toContain("Indiquez les pages (ex. 1-3,5).");
    expect(validateToolOptions("delete-pages", base)).toContain("Indiquez les pages (ex. 1-3,5).");
    expect(validateToolOptions("split", { ...base, ranges: "1-2" })).toEqual([]);
  });

  it("exige un angle, un texte de filigrane, un ordre de pages et une page de signature", () => {
    expect(validateToolOptions("rotate", base)[0]).toMatch(/angle/i);
    expect(validateToolOptions("rotate", { ...base, angle: 90 })).toEqual([]);
    expect(validateToolOptions("watermark", base)[0]).toMatch(/filigrane/i);
    expect(validateToolOptions("watermark", { ...base, watermarkText: "CONFIDENTIEL" })).toEqual([]);
    expect(validateToolOptions("organize", base)[0]).toMatch(/ordre/i);
    expect(validateToolOptions("organize", { ...base, pageOrder: "3,1,2" })).toEqual([]);
    expect(validateToolOptions("sign", base)[0]).toMatch(/signature/i);
    expect(validateToolOptions("sign", { ...base, signPage: 1 })).toEqual([]);
  });

  it("n'exige aucune option pour merge, compress et images-to-pdf", () => {
    for (const toolId of ["merge", "compress", "images-to-pdf"] as const) {
      expect(validateToolOptions(toolId, base)).toEqual([]);
    }
  });
});

describe("toolOptionsSchema", () => {
  it("applique les valeurs par défaut de mise en page", () => {
    const parsed = toolOptionsSchema.parse({});
    expect(parsed.layout).toBe("none");
    expect(parsed.format).toBe("original");
    expect(parsed.language).toBe("fr");
  });

  it("rejette les valeurs hors bornes", () => {
    expect(toolOptionsSchema.safeParse({ angle: 45 }).success).toBe(false);
    expect(toolOptionsSchema.safeParse({ watermarkOpacity: 0.01 }).success).toBe(false);
    expect(toolOptionsSchema.safeParse({ watermarkOpacity: 1.2 }).success).toBe(false);
    expect(toolOptionsSchema.safeParse({ numberingStart: 0 }).success).toBe(false);
    expect(toolOptionsSchema.safeParse({ signWidth: 0.95 }).success).toBe(false);
    expect(toolOptionsSchema.safeParse({ layout: "magazine" }).success).toBe(false);
    expect(toolOptionsSchema.safeParse({ format: "Letter" }).success).toBe(false);
  });

  it("accepte des options valides complètes", () => {
    const parsed = toolOptionsSchema.safeParse({
      watermarkText: "Brouillon",
      watermarkOpacity: 0.25,
      numberingStart: 1,
      signPage: 2,
      signX: 0.5,
      signY: 0.1,
      signWidth: 0.3,
      layout: "corporate",
      format: "A4",
      language: "en",
      title: "Rapport annuel",
    });
    expect(parsed.success).toBe(true);
  });
});

describe("createJobSchema", () => {
  const input = { key: "users/abc/123/file.pdf", name: "file.pdf", contentType: "application/pdf", size: 1024 };

  it("accepte un travail valide", () => {
    const parsed = createJobSchema.safeParse({ toolId: "merge", inputs: [input, { ...input, name: "b.pdf" }], options: {} });
    expect(parsed.success).toBe(true);
  });

  it("refuse un outil inconnu, une liste vide ou trop longue", () => {
    expect(createJobSchema.safeParse({ toolId: "hack", inputs: [input], options: {} }).success).toBe(false);
    expect(createJobSchema.safeParse({ toolId: "merge", inputs: [], options: {} }).success).toBe(false);
    expect(createJobSchema.safeParse({ toolId: "merge", inputs: Array.from({ length: 21 }, () => input), options: {} }).success).toBe(false);
  });

  it("refuse des tailles invalides", () => {
    expect(createJobSchema.safeParse({ toolId: "merge", inputs: [{ ...input, size: 0 }], options: {} }).success).toBe(false);
    expect(createJobSchema.safeParse({ toolId: "merge", inputs: [{ ...input, size: 700 * 1024 * 1024 }], options: {} }).success).toBe(false);
  });
});

describe("registerSchema", () => {
  it("normalise l'email et accepte un mot de passe conforme", () => {
    const parsed = registerSchema.parse({ email: "  User@Example.COM ", fullName: " Ada Lovelace ", password: "motdepasse1" });
    expect(parsed.email).toBe("user@example.com");
    expect(parsed.fullName).toBe("Ada Lovelace");
  });

  it("rejette un mot de passe faible", () => {
    expect(registerSchema.safeParse({ email: "a@b.co", fullName: "Ada", password: "short1" }).success).toBe(false);
    expect(registerSchema.safeParse({ email: "a@b.co", fullName: "Ada", password: "onlyletters" }).success).toBe(false);
    expect(registerSchema.safeParse({ email: "a@b.co", fullName: "Ada", password: "123456789" }).success).toBe(false);
    expect(registerSchema.safeParse({ email: "not-an-email", fullName: "Ada", password: "motdepasse1" }).success).toBe(false);
    expect(registerSchema.safeParse({ email: "a@b.co", fullName: "A", password: "motdepasse1" }).success).toBe(false);
  });
});

describe("checkoutSchema", () => {
  it("accepte un paiement Mobile Money valide", () => {
    expect(checkoutSchema.safeParse({ planId: "starter", country: "ci", network: "wave_ci", phone: "+2250701020304" }).success).toBe(true);
    expect(checkoutSchema.safeParse({ planId: "pro", country: "SN", network: "orange_sn", phone: "770000000" }).success).toBe(true);
  });

  it("accepte la carte bancaire quel que soit le pays", () => {
    expect(checkoutSchema.safeParse({ planId: "pro", country: "FR", network: "card", phone: "+33612345678" }).success).toBe(true);
  });

  it("refuse le plan free, un réseau inconnu pour le pays, un pays inconnu et un téléphone invalide", () => {
    expect(checkoutSchema.safeParse({ planId: "free", country: "CI", network: "wave_ci", phone: "0701020304" }).success).toBe(false);
    expect(checkoutSchema.safeParse({ planId: "starter", country: "CI", network: "orange_sn", phone: "0701020304" }).success).toBe(false);
    expect(checkoutSchema.safeParse({ planId: "starter", country: "ZZ", network: "wave_ci", phone: "0701020304" }).success).toBe(false);
    expect(checkoutSchema.safeParse({ planId: "starter", country: "CI", network: "wave_ci", phone: "abc" }).success).toBe(false);
  });
});

describe("aiRunSchema", () => {
  it("accepte le résumé sur un document", () => {
    expect(aiRunSchema.safeParse({ feature: "summarize", documentIds: [UUID] }).success).toBe(true);
  });

  it("impose deux documents pour Smart Compare", () => {
    expect(aiRunSchema.safeParse({ feature: "compare", documentIds: [UUID] }).success).toBe(false);
    expect(aiRunSchema.safeParse({ feature: "compare", documentIds: [UUID, UUID] }).success).toBe(true);
    expect(aiRunSchema.safeParse({ feature: "compare", documentIds: [UUID, UUID2] }).success).toBe(true);
    expect(aiRunSchema.safeParse({ feature: "compare", documentIds: [UUID, UUID2, UUID] }).success).toBe(false);
  });

  it("exige une question pour le chat et une langue pour la traduction", () => {
    expect(aiRunSchema.safeParse({ feature: "chat", documentIds: [UUID] }).success).toBe(false);
    expect(aiRunSchema.safeParse({ feature: "chat", documentIds: [UUID], question: "a" }).success).toBe(false);
    expect(aiRunSchema.safeParse({ feature: "chat", documentIds: [UUID], question: "Quel est le montant ?" }).success).toBe(true);
    expect(aiRunSchema.safeParse({ feature: "translate", documentIds: [UUID] }).success).toBe(false);
    expect(aiRunSchema.safeParse({ feature: "translate", documentIds: [UUID], targetLanguage: "en" }).success).toBe(true);
  });

  it("refuse une fonctionnalité inconnue, un identifiant non UUID ou plus de 5 documents", () => {
    expect(aiRunSchema.safeParse({ feature: "ocr", documentIds: [UUID] }).success).toBe(false);
    expect(aiRunSchema.safeParse({ feature: "summarize", documentIds: ["abc"] }).success).toBe(false);
    expect(aiRunSchema.safeParse({ feature: "chat", documentIds: [UUID, UUID, UUID, UUID, UUID, UUID], question: "Bonjour ?" }).success).toBe(false);
  });
});

describe("templates et administration", () => {
  it("valide un modèle", () => {
    expect(templateSchema.safeParse({ name: "Mon modèle", toolId: "split", settings: { ranges: "1-2", layout: "minimal", format: "A4", language: "fr" } }).success).toBe(true);
    expect(templateSchema.safeParse({ name: "", toolId: "split", settings: {} }).success).toBe(false);
    expect(templateSchema.safeParse({ name: "x", toolId: "nope", settings: {} }).success).toBe(false);
  });

  it("valide les changements de plan et de rôle administrateur", () => {
    expect(adminSetPlanSchema.safeParse({ plan: "pro", durationDays: 30 }).success).toBe(true);
    expect(adminSetPlanSchema.safeParse({ plan: "pro", durationDays: 0 }).success).toBe(false);
    expect(adminSetPlanSchema.safeParse({ plan: "free" }).success).toBe(true);
    expect(adminSetRoleSchema.safeParse({ role: "admin" }).success).toBe(true);
    expect(adminSetRoleSchema.safeParse({ role: "owner" }).success).toBe(false);
  });
});

describe("cohérence du catalogue d'outils", () => {
  it("contient 20 outils dont 9 non implémentés, avec des options déclarées", () => {
    expect(TOOLS).toHaveLength(20);
    const notImplemented = TOOLS.filter((t) => !t.implemented).map((t) => t.id).sort();
    expect(notImplemented).toEqual([
      "advanced-format",
      "compare",
      "encadrement",
      "image-watermark",
      "layout",
      "multi-signature",
      "pdf-to-images",
      "protect",
      "workflow",
    ]);
    expect(TOOLS.find((t) => t.id === "selective-rotate")!.implemented).toBe(true);
    expect(new Set(TOOLS.map((t) => t.id)).size).toBe(TOOLS.length);
    const sign = TOOLS.find((t) => t.id === "sign")!;
    expect(sign.optionFields).toContain("signImage");
    expect(sign.plan).toBe("pro");
    expect(TOOLS.find((t) => t.id === "watermark")!.plan).toBe("starter");
    expect(TOOLS.find((t) => t.id === "merge")!.plan).toBe("free");
  });
});
