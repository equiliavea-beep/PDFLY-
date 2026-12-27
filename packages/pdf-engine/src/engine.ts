import {
  PDFDocument,
  StandardFonts,
  degrees,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import type { ToolId } from "@pdfly/shared";
import { PdfEngineError } from "./errors";
import { parsePageOrder, parsePageRanges } from "./ranges";
import { applyLayout, sanitizeText, type DocLanguage, type LayoutTemplate, type PageFormat } from "./layout";

export interface EngineInput {
  bytes: Uint8Array;
  contentType: string;
  name: string;
}

export interface EngineOptions {
  ranges?: string;
  angle?: 90 | 180 | 270;
  watermarkText?: string;
  watermarkOpacity?: number;
  numberingStart?: number;
  pageOrder?: string;
  signPage?: number;
  signX?: number;
  signY?: number;
  signWidth?: number;
  layout?: LayoutTemplate;
  format?: PageFormat;
  language?: DocLanguage;
  title?: string;
}

export interface EngineResult {
  bytes: Uint8Array;
  filename: string;
  mimeType: string;
  pageCount: number;
  notes: string[];
}

const MAX_PAGES_OUTPUT = 10000;

const OUTPUT_NAMES: Record<ToolId, string> = {
  merge: "fusion.pdf",
  split: "extrait.pdf",
  compress: "compresse.pdf",
  rotate: "rotation.pdf",
  "delete-pages": "sans-pages.pdf",
  "images-to-pdf": "images.pdf",
  "pdf-to-images": "images.zip",
  watermark: "filigrane.pdf",
  numbering: "numerote.pdf",
  organize: "organise.pdf",
  protect: "protege.pdf",
  sign: "signe.pdf",
  layout: "mise-en-page.pdf",
  "image-watermark": "watermark-image.pdf",
  "selective-rotate": "rotation-selective.pdf",
  "advanced-format": "formatage-avance.pdf",
  "multi-signature": "multi-signature.pdf",
  encadrement: "encadrement.pdf",
  compare: "difference.pdf",
  workflow: "workflow.pdf",
};

async function loadPdf(input: EngineInput | undefined): Promise<PDFDocument> {
  if (!input) throw new PdfEngineError("INVALID_PDF", "Aucun fichier PDF fourni.");
  try {
    return await PDFDocument.load(input.bytes, { ignoreEncryption: true });
  } catch {
    throw new PdfEngineError("INVALID_PDF", `Impossible de lire le PDF « ${input.name} » (fichier corrompu ou protégé).`);
  }
}

export async function countPdfPages(bytes: Uint8Array): Promise<number> {
  const doc = await loadPdf({ bytes, contentType: "application/pdf", name: "document.pdf" });
  return doc.getPageCount();
}

function isPng(input: EngineInput): boolean {
  return input.contentType.toLowerCase().includes("png") || /\.png$/i.test(input.name);
}

async function embedImage(doc: PDFDocument, input: EngineInput): Promise<PDFImage> {
  try {
    return isPng(input) ? await doc.embedPng(input.bytes) : await doc.embedJpg(input.bytes);
  } catch {
    throw new PdfEngineError("INVALID_IMAGE", `Image invalide : « ${input.name} » (JPG ou PNG attendu).`);
  }
}

async function handleMerge(inputs: EngineInput[]): Promise<Uint8Array> {
  if (inputs.length < 2) throw new PdfEngineError("INVALID_OPTIONS", "Sélectionnez au moins deux PDF à fusionner.");
  const out = await PDFDocument.create();
  let total = 0;
  for (const input of inputs) {
    const doc = await loadPdf(input);
    const pages = doc.getPages();
    if (total + pages.length > MAX_PAGES_OUTPUT) {
      throw new PdfEngineError("TOO_MANY_PAGES", "Le PDF fusionné dépasse la limite de pages.");
    }
    total += pages.length;
    const copied = await out.copyPages(doc, doc.getPageIndices());
    copied.forEach((p) => out.addPage(p));
  }
  return out.save();
}

async function handleSplit(input: EngineInput, options: EngineOptions): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const doc = await loadPdf(input);
  const pages = parsePageRanges(options.ranges ?? "", doc.getPageCount());
  const out = await PDFDocument.create();
  const copied = await out.copyPages(doc, pages.map((p) => p - 1));
  copied.forEach((p) => out.addPage(p));
  return { bytes: await out.save(), pageCount: pages.length };
}

async function handleCompress(input: EngineInput): Promise<{ bytes: Uint8Array; note: string }> {
  const doc = await loadPdf(input);
  const saved = await doc.save({ useObjectStreams: true });
  if (saved.byteLength < input.bytes.byteLength) {
    return {
      bytes: saved,
      note: `Taille réduite de ${Math.round((1 - saved.byteLength / input.bytes.byteLength) * 100)} % (optimisation de structure).`,
    };
  }
  return { bytes: input.bytes, note: "Aucun gain possible : la structure du PDF est déjà optimisée. Le fichier est retourné tel quel." };
}

async function handleRotate(input: EngineInput, options: EngineOptions): Promise<Uint8Array> {
  const angle = options.angle;
  if (angle !== 90 && angle !== 180 && angle !== 270) {
    throw new PdfEngineError("INVALID_OPTIONS", "Angle de rotation invalide (90, 180 ou 270).");
  }
  const doc = await loadPdf(input);
  for (const page of doc.getPages()) {
    page.setRotation(degrees((page.getRotation().angle + angle) % 360));
  }
  return doc.save();
}

async function handleDeletePages(input: EngineInput, options: EngineOptions): Promise<Uint8Array> {
  const doc = await loadPdf(input);
  const pageCount = doc.getPageCount();
  const toDelete = new Set(parsePageRanges(options.ranges ?? "", pageCount).map((p) => p - 1));
  if (toDelete.size >= pageCount) {
    throw new PdfEngineError("INVALID_RANGE", "Vous ne pouvez pas supprimer toutes les pages.");
  }
  for (let i = pageCount - 1; i >= 0; i--) {
    if (toDelete.has(i)) doc.removePage(i);
  }
  return doc.save();
}

async function handleImagesToPdf(inputs: EngineInput[]): Promise<{ bytes: Uint8Array; pageCount: number }> {
  if (inputs.length < 1) throw new PdfEngineError("INVALID_OPTIONS", "Ajoutez au moins une image.");
  const out = await PDFDocument.create();
  for (const input of inputs) {
    const image = await embedImage(out, input);
    const page = out.addPage([image.width, image.height]);
    page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
  }
  return { bytes: await out.save(), pageCount: inputs.length };
}

async function handleWatermark(input: EngineInput, options: EngineOptions): Promise<Uint8Array> {
  const text = sanitizeText(options.watermarkText);
  if (!text) throw new PdfEngineError("INVALID_OPTIONS", "Texte du filigrane requis.");
  const doc = await loadPdf(input);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const opacity = Math.min(1, Math.max(0.05, options.watermarkOpacity ?? 0.18));
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const size = Math.max(12, Math.min(64, width / Math.max(8, text.length * 0.72)));
    const textWidth = font.widthOfTextAtSize(text, size);
    const rad = Math.PI / 4;
    // Centre approximatif du texte pivoté autour de son origine.
    const x = Math.max(12, (width - textWidth * Math.cos(rad)) / 2 - size);
    const y = Math.max(24, (height - textWidth * Math.sin(rad)) / 2 + size / 2);
    page.drawText(text, {
      x,
      y,
      size,
      font,
      color: rgb(0.42, 0.45, 0.52),
      opacity,
      rotate: degrees(45),
    });
  }
  return doc.save();
}

async function handleNumbering(input: EngineInput, options: EngineOptions): Promise<Uint8Array> {
  const doc = await loadPdf(input);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const start = options.numberingStart ?? 1;
  doc.getPages().forEach((page, index) => {
    const label = String(start + index);
    const { width } = page.getSize();
    page.drawText(label, {
      x: (width - font.widthOfTextAtSize(label, 10)) / 2,
      y: 24,
      size: 10,
      font,
      color: rgb(0.25, 0.28, 0.34),
    });
  });
  return doc.save();
}

async function handleOrganize(input: EngineInput, options: EngineOptions): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const doc = await loadPdf(input);
  const order = parsePageOrder(options.pageOrder ?? "", doc.getPageCount());
  const out = await PDFDocument.create();
  for (const index of order) {
    const [copied] = await out.copyPages(doc, [index]);
    out.addPage(copied);
  }
  return { bytes: await out.save(), pageCount: order.length };
}

async function handleSign(inputs: EngineInput[], options: EngineOptions): Promise<Uint8Array> {
  if (inputs.length < 2) {
    throw new PdfEngineError("INVALID_OPTIONS", "Ajoutez la signature (image PNG) en second fichier.");
  }
  const doc = await loadPdf(inputs[0]);
  const sigInput = inputs[1];
  if (!isPng(sigInput)) {
    throw new PdfEngineError("INVALID_IMAGE", "La signature doit être une image PNG (fond transparent recommandé).");
  }
  const pageCount = doc.getPageCount();
  const pageNumber = options.signPage ?? 1;
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pageCount) {
    throw new PdfEngineError("INVALID_OPTIONS", `La page ${pageNumber} n'existe pas (${pageCount} pages).`);
  }
  const image = await embedImage(doc, sigInput);
  const page: PDFPage = doc.getPage(pageNumber - 1);
  const { width, height } = page.getSize();
  const widthFraction = Math.min(0.8, Math.max(0.05, options.signWidth ?? 0.28));
  const drawWidth = width * widthFraction;
  const drawHeight = (drawWidth * image.height) / image.width;
  const x = Math.min(width - drawWidth, Math.max(0, (options.signX ?? 0.62) * width));
  const y = Math.min(height - drawHeight, Math.max(0, (options.signY ?? 0.08) * height));
  page.drawImage(image, { x, y, width: drawWidth, height: drawHeight });
  return doc.save();
}

/**
 * Exécute un outil PDFly sur les entrées fournies (en mémoire).
 * Aucune donnée n'est simulée : toute erreur métier lève une PdfEngineError.
 */
export async function runTool(toolId: ToolId, inputs: EngineInput[], options: EngineOptions = {}): Promise<EngineResult> {
  const notes: string[] = [];
  let bytes: Uint8Array;
  let filename = OUTPUT_NAMES[toolId] ?? "resultat.pdf";

  switch (toolId) {
    case "merge":
      bytes = await handleMerge(inputs);
      break;
    case "split": {
      const r = await handleSplit(inputs[0], options);
      bytes = r.bytes;
      break;
    }
    case "compress": {
      const r = await handleCompress(inputs[0]);
      bytes = r.bytes;
      notes.push(r.note);
      break;
    }
    case "rotate":
      bytes = await handleRotate(inputs[0], options);
      break;
    case "delete-pages":
      bytes = await handleDeletePages(inputs[0], options);
      break;
    case "images-to-pdf": {
      const r = await handleImagesToPdf(inputs);
      bytes = r.bytes;
      break;
    }
    case "watermark":
      bytes = await handleWatermark(inputs[0], options);
      break;
    case "numbering":
      bytes = await handleNumbering(inputs[0], options);
      break;
    case "organize": {
      const r = await handleOrganize(inputs[0], options);
      bytes = r.bytes;
      break;
    }
    case "sign":
      bytes = await handleSign(inputs, options);
      break;
    case "pdf-to-images":
    case "protect":
    case "layout":
    case "image-watermark":
    case "selective-rotate":
    case "advanced-format":
    case "multi-signature":
    case "encadrement":
    case "compare":
    case "workflow":
      throw new PdfEngineError("NOT_IMPLEMENTED", "Cet outil n'est pas encore disponible.");
    default:
      throw new PdfEngineError("NOT_IMPLEMENTED", "Outil inconnu.");
  }

  const layoutOptions = {
    layout: options.layout ?? "none",
    format: options.format ?? "original",
    language: options.language ?? "fr",
    title: options.title || filename.replace(/\.pdf$/i, ""),
    author: "PDFly FLOW",
  };
  if (layoutOptions.layout !== "none" || layoutOptions.format !== "original") {
    bytes = await applyLayout(bytes, layoutOptions);
  }

  const finalDoc = await loadPdf({ bytes, contentType: "application/pdf", name: filename });
  const pageCount = finalDoc.getPageCount();
  if (pageCount < 1) throw new PdfEngineError("INVALID_PDF", "Le document résultant est vide.");

  return { bytes, filename, mimeType: "application/pdf", pageCount, notes };
}
