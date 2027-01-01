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
  | "sign";

export type ToolOptionField =
  | "ranges"
  | "angle"
  | "watermarkText"
  | "watermarkOpacity"
  | "numberingStart"
  | "pageOrder"
  | "signPage"
  | "signImage"
  | "compressionLevel";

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
    description: "Réduisez le poids d'un PDF : optimisation de la structure et recompression des images JPEG intégrées.",
    category: "Optimiser",
    plan: "free",
    implemented: true,
    input: "single",
    accept: ["application/pdf"],
    optionFields: ["compressionLevel"],
    outputName: "compresse.pdf",
    note: "L'optimisation de structure est sans perte. Aux niveaux Équilibré et Fort, les images JPEG intégrées (RVB) sont recompressées avec une légère perte de qualité ; le texte reste sélectionnable. Si aucune réduction n'est possible, le fichier d'origine est conservé et le résultat est affiché honnêtement.",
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
    implemented: true,
    input: "single",
    accept: ["application/pdf"],
    optionFields: [],
    outputName: "images.zip",
    note: "Chaque page est exportée en PNG puis regroupée dans un ZIP.",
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
    note: "Protection par mot de passe — non disponible pour le moment (bientôt). Aucun chiffrement n'est simulé.",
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
