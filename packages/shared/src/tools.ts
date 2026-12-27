import type { PlanId } from "./plans";

export type ToolCategory = "Organiser" | "Convertir" | "Optimiser" | "Éditer" | "Sécuriser";

export const TOOL_CATEGORIES: ToolCategory[] = ["Organiser", "Convertir", "Optimiser", "Éditer", "Sécuriser"];

export type ToolId =
  | "merge"
  | "split"
  | "compress"
  | "rotate"
  | "delete-pages"
  | "images-to-pdf"
  | "pdf-to-images"
  | "watermark"
  | "numbering"
  | "organize"
  | "protect"
  | "sign"
  | "layout"
  | "image-watermark"
  | "selective-rotate"
  | "advanced-format"
  | "multi-signature"
  | "encadrement"
  | "compare"
  | "workflow";

export type ToolOptionField =
  | "ranges"
  | "angle"
  | "watermarkText"
  | "watermarkOpacity"
  | "numberingStart"
  | "pageOrder"
  | "signPage"
  | "signImage"
  | "pageFormat"
  | "layoutType"
  | "borderColor"
  | "borderWidth"
  | "margin"
  | "margins"
  | "columns"
  | "lineHeight"
  | "signPages"
  | "signImages"
  | "imagePath"
  | "steps"
  | "conditions";

export interface ToolDefinition {
  id: ToolId;
  name: string;
  description: string;
  category: ToolCategory;
  plan: PlanId;
  implemented: boolean;
  /** Nombre de fichiers attendu : "single" ou "multiple". */
  input: "single" | "multiple";
  /** Types MIME acceptés pour les entrées. */
  accept: string[];
  optionFields: ToolOptionField[];
  outputName: string;
  /** Note honnête affichée à l'utilisateur sur les limites de l'outil. */
  note?: string;
}

export const TOOLS: ToolDefinition[] = [
  {
    id: "merge",
    name: "Fusionner PDF",
    description: "Combinez plusieurs PDF en un seul document, dans l'ordre choisi.",
    category: "Organiser",
    plan: "free",
    implemented: true,
    input: "multiple",
    accept: ["application/pdf"],
    optionFields: [],
    outputName: "fusion.pdf",
  },
  {
    id: "split",
    name: "Diviser PDF",
    description: "Extrayez les pages de votre choix dans un nouveau PDF.",
    category: "Organiser",
    plan: "free",
    implemented: true,
    input: "single",
    accept: ["application/pdf"],
    optionFields: ["ranges"],
    outputName: "extrait.pdf",
  },
  {
    id: "compress",
    name: "Compresser PDF",
    description: "Réduisez le poids d'un PDF en optimisant la structure du fichier.",
    category: "Optimiser",
    plan: "free",
    implemented: true,
    input: "single",
    accept: ["application/pdf"],
    optionFields: [],
    outputName: "compresse.pdf",
    note: "Optimise la structure interne (flux d'objets). Le gain dépend du PDF source et ne recompresse pas les images.",
  },
  {
    id: "rotate",
    name: "Rotation PDF",
    description: "Faites pivoter toutes les pages de 90°, 180° ou 270°.",
    category: "Organiser",
    plan: "free",
    implemented: true,
    input: "single",
    accept: ["application/pdf"],
    optionFields: ["angle"],
    outputName: "rotation.pdf",
  },
  {
    id: "delete-pages",
    name: "Supprimer pages",
    description: "Retirez définitivement les pages choisies de votre PDF.",
    category: "Organiser",
    plan: "free",
    implemented: true,
    input: "single",
    accept: ["application/pdf"],
    optionFields: ["ranges"],
    outputName: "sans-pages.pdf",
  },
  {
    id: "images-to-pdf",
    name: "Image → PDF",
    description: "Convertissez vos images JPG et PNG en un PDF, une page par image.",
    category: "Convertir",
    plan: "free",
    implemented: true,
    input: "multiple",
    accept: ["image/jpeg", "image/png"],
    optionFields: [],
    outputName: "images.pdf",
  },
  {
    id: "pdf-to-images",
    name: "PDF → Image",
    description: "Transformez chaque page d'un PDF en image PNG.",
    category: "Convertir",
    plan: "starter",
    implemented: false,
    input: "single",
    accept: ["application/pdf"],
    optionFields: [],
    outputName: "images.zip",
    note: "Bientôt disponible — aucun résultat simulé",
  },
  {
    id: "watermark",
    name: "Filigrane",
    description: "Ajoutez un texte en filigrane sur toutes les pages de votre PDF.",
    category: "Éditer",
    plan: "starter",
    implemented: true,
    input: "single",
    accept: ["application/pdf"],
    optionFields: ["watermarkText", "watermarkOpacity"],
    outputName: "filigrane.pdf",
  },
  {
    id: "numbering",
    name: "Numérotation",
    description: "Insérez un numéro de page en bas de chaque page.",
    category: "Éditer",
    plan: "starter",
    implemented: true,
    input: "single",
    accept: ["application/pdf"],
    optionFields: ["numberingStart"],
    outputName: "numerote.pdf",
  },
  {
    id: "organize",
    name: "Organiser PDF",
    description: "Réordonnez les pages de votre PDF dans l'ordre que vous souhaitez.",
    category: "Organiser",
    plan: "starter",
    implemented: true,
    input: "single",
    accept: ["application/pdf"],
    optionFields: ["pageOrder"],
    outputName: "organise.pdf",
  },
  {
    id: "protect",
    name: "Protéger PDF",
    description: "Ajoutez une protection par mot de passe à votre PDF.",
    category: "Sécuriser",
    plan: "pro",
    implemented: false,
    input: "single",
    accept: ["application/pdf"],
    optionFields: [],
    outputName: "protege.pdf",
    note: "Protection par mot de passe — mise en développement, affichée comme « Bientôt disponible »",
  },
  {
    id: "sign",
    name: "Signer PDF",
    description: "Apposez votre signature manuscrite (image PNG) sur une page du PDF.",
    category: "Éditer",
    plan: "pro",
    implemented: true,
    input: "single",
    accept: ["application/pdf"],
    optionFields: ["signPage", "signImage"],
    outputName: "signe.pdf",
    note: "Signature visuelle (image PNG apposée sur le document). Ce n'est pas une signature électronique certifiée avec certificat.",
  },
  /* --- OUTILS AJOUTÉS POUR PORTER À 20 OUTILS TOTAUX --- */

  /* Starter tools (add 3 new) */
  {
    id: "layout",
    name: "Mise en page",
    description: "Choisissez un format de page et une mise en page pour votre document.",
    category: "Éditer",
    plan: "starter",
    implemented: false,
    input: "single",
    accept: ["application/pdf"],
    optionFields: ["pageFormat", "layoutType"],
    outputName: "mise-en-page.pdf",
    note: "En développement — mise en page en cours de réalisation.",
  },
  {
    id: "image-watermark",
    name: "Filigrane image",
    description: "Ajoutez une image en filigrane sur chaque page du PDF.",
    category: "Éditer",
    plan: "starter",
    implemented: false,
    input: "single",
    accept: ["application/pdf"],
    optionFields: ["imagePath", "watermarkOpacity"],
    outputName: "watermark-image.pdf",
    note: "En développement — filigrane image en cours de réalisation.",
  },
  {
    id: "selective-rotate",
    name: "Rotation sélective",
    description: "Faites pivoter des pages spécifiques de 90°, 180° ou 270°.",
    category: "Organiser",
    plan: "starter",
    implemented: true,
    input: "single",
    accept: ["application/pdf"],
    optionFields: ["ranges", "angle"],
    outputName: "rotation-selective.pdf",
  },

  /* Pro tools (add 3 new) */
  {
    id: "advanced-format",
    name: "Formatage avancé",
    description: "Personnalisez les marges, colonnes et interlignage de votre PDF.",
    category: "Sécuriser",
    plan: "pro",
    implemented: false,
    input: "single",
    accept: ["application/pdf"],
    optionFields: ["margins", "columns", "lineHeight"],
    outputName: "formatage-avance.pdf",
    note: "En développement — formatage avancé en cours de réalisation.",
  },
  {
    id: "multi-signature",
    name: "Signature multiple",
    description: "Apposez plusieurs signatures PNG sur différentes pages d'un même document.",
    category: "Éditer",
    plan: "pro",
    implemented: false,
    input: "single",
    accept: ["application/pdf"],
    optionFields: ["signPages", "signImages"],
    outputName: "multi-signature.pdf",
    note: "En développement — signature multiple en cours de réalisation.",
  },
  {
    id: "encadrement",
    name: "Encadrement PDF",
    description: "Ajoutez une bordure décorative autour de chaque page.",
    category: "Sécuriser",
    plan: "pro",
    implemented: false,
    input: "single",
    accept: ["application/pdf"],
    optionFields: ["borderColor", "borderWidth", "margin"],
    outputName: "encadrement.pdf",
    note: "En développement — encadrement en cours de réalisation.",
  },

  /* Tools en développement (2 new) */
  {
    id: "compare",
    name: "Comparer PDF",
    description: "Identifiez les différences entre deux documents téléchargés.",
    category: "Convertir",
    plan: "pro",
    implemented: false,
    input: "multiple",
    accept: ["application/pdf"],
    optionFields: [],
    outputName: "différence.pdf",
    note: "En développement — comparaison en cours de réalisation",
  },
  {
    id: "workflow",
    name: "Workflow PDF",
    description: "Automatisez une série d'opérations sur vos documents.",
    category: "Organiser",
    plan: "pro",
    implemented: false,
    input: "multiple",
    accept: ["application/pdf"],
    optionFields: ["steps", "conditions"],
    outputName: "workflow.pdf",
    note: "Planifiée pour une future version",
  },
];

export const TOOL_MAP: Record<ToolId, ToolDefinition> = TOOLS.reduce(
  (acc, tool) => {
    acc[tool.id] = tool;
    return acc;
  },
  {} as Record<ToolId, ToolDefinition>,
);

export function getTool(id: string | undefined | null): ToolDefinition | undefined {
  if (!id) return undefined;
  return TOOL_MAP[id as ToolId];
}

export function isToolId(value: unknown): value is ToolId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(TOOL_MAP, value);
}
