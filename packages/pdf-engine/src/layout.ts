import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import { PdfEngineError } from "./errors";

export type LayoutTemplate = "none" | "classique" | "editorial" | "minimal" | "corporate";
export type PageFormat = "original" | "A4" | "A5" | "A3";
export type DocLanguage = "fr" | "en" | "es";

export interface LayoutOptions {
  layout?: LayoutTemplate;
  format?: PageFormat;
  language?: DocLanguage;
  title?: string;
  author?: string;
}

/** Dimensions en points (portrait), identiques à la référence. */
export const FORMAT_SIZES: Record<Exclude<PageFormat, "original">, [number, number]> = {
  A3: [841.89, 1190.55],
  A4: [595.28, 841.89],
  A5: [419.53, 595.28],
};

const COPY: Record<DocLanguage, { prepared: string; date: string; format: string; pages: string; footer: string }> = {
  fr: { prepared: "Préparé par", date: "Date", format: "Format", pages: "pages", footer: "Généré avec PDFly FLOW" },
  en: { prepared: "Prepared by", date: "Date", format: "Format", pages: "pages", footer: "Generated with PDFly FLOW" },
  es: { prepared: "Preparado por", date: "Fecha", format: "Formato", pages: "páginas", footer: "Generado con PDFly FLOW" },
};

const LOCALES: Record<DocLanguage, string> = { fr: "fr-FR", en: "en-GB", es: "es-ES" };

const INK: RGB = rgb(0.075, 0.09, 0.13);
const ACCENT: RGB = rgb(0.1, 0.57, 0.94);
const MUTED: RGB = rgb(0.45, 0.48, 0.55);
const WHITE: RGB = rgb(1, 1, 1);

/** Remplace les caractères non supportés par les polices standard WinAnsi. */
export function sanitizeText(value: unknown): string {
  return String(value ?? "")
    .replace(/[^\x20-\x7E\u00A0-\u00FF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wrapLines(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = sanitizeText(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 4);
}

interface CoverMeta {
  size: [number, number];
  title: string;
  author: string;
  date: string;
  pageCount: number;
}

async function addCoverPage(doc: PDFDocument, template: Exclude<LayoutTemplate, "none">, language: DocLanguage, meta: CoverMeta) {
  const page = doc.addPage(meta.size);
  const { width, height } = page.getSize();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const copy = COPY[language] ?? COPY.fr;
  const margin = Math.max(48, width * 0.1);
  const usable = width - margin * 2;
  const titleSize = template === "editorial" ? 34 : template === "minimal" ? 24 : 30;
  const centered = template !== "editorial" && template !== "corporate";
  const titleLines = wrapLines(meta.title, bold, titleSize, usable);
  const infoLines = [
    `${copy.prepared} ${meta.author || "PDFly FLOW"}`,
    `${copy.date} ${meta.date}`,
    `${copy.format} · ${meta.pageCount} ${copy.pages}`,
  ];

  if (template === "corporate") {
    const band = Math.max(120, height * 0.18);
    page.drawRectangle({ x: 0, y: height - band, width, height: band, color: INK });
    let y = height - band / 2 - (titleLines.length * titleSize) / 2 + titleSize;
    for (const line of titleLines) {
      page.drawText(line, { x: margin, y, size: titleSize, font: bold, color: WHITE });
      y -= titleSize * 1.15;
    }
    let infoY = height - band - 48;
    for (const line of infoLines) {
      page.drawText(sanitizeText(line), { x: margin, y: infoY, size: 11, font: regular, color: MUTED });
      infoY -= 18;
    }
  } else {
    if (template === "editorial") {
      page.drawRectangle({ x: margin, y: height * 0.32, width: 3, height: height * 0.42, color: ACCENT });
    }
    let y = height * (template === "minimal" ? 0.66 : 0.7);
    if (template === "classique") {
      page.drawRectangle({ x: width / 2 - 32, y: y + titleSize + 34, width: 64, height: 3, color: ACCENT });
    }
    if (template === "minimal") {
      page.drawRectangle({ x: margin, y: y + titleSize + 26, width: usable, height: 0.8, color: rgb(0.85, 0.87, 0.9) });
    }
    const xFor = (text: string, size: number) =>
      centered ? (width - bold.widthOfTextAtSize(text, size)) / 2 : margin + 18;
    for (const line of titleLines) {
      page.drawText(line, { x: xFor(line, titleSize), y, size: titleSize, font: bold, color: INK });
      y -= titleSize * 1.15;
    }
    let infoY = y - 26;
    for (const line of infoLines) {
      const clean = sanitizeText(line);
      const x = centered ? (width - regular.widthOfTextAtSize(clean, 11)) / 2 : margin + 18;
      page.drawText(clean, { x, y: infoY, size: 11, font: regular, color: MUTED });
      infoY -= 18;
    }
  }

  const footer = sanitizeText(copy.footer);
  page.drawText(footer, {
    x: (width - regular.widthOfTextAtSize(footer, 9)) / 2,
    y: Math.max(36, height * 0.06),
    size: 9,
    font: regular,
    color: MUTED,
  });
}

/**
 * Applique la mise en page PDFly : page de couverture (classique, éditorial,
 * minimal, corporate) et/ou redimensionnement des pages au format choisi.
 * Si tout est "original"/"none", le document est retourné tel quel.
 */
export async function applyLayout(pdfBytes: Uint8Array, options: LayoutOptions = {}): Promise<Uint8Array> {
  const layout = options.layout ?? "none";
  const format = options.format ?? "original";
  const language = options.language ?? "fr";
  const hasCover = layout !== "none";
  const targetSize = format !== "original" ? FORMAT_SIZES[format] : null;
  if (!hasCover && !targetSize) return pdfBytes;

  let source: PDFDocument;
  try {
    source = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  } catch {
    throw new PdfEngineError("INVALID_PDF", "Impossible de lire le PDF pour appliquer la mise en page.");
  }
  const out = await PDFDocument.create();
  if (hasCover) {
    await addCoverPage(out, layout as Exclude<LayoutTemplate, "none">, language, {
      size: targetSize ?? FORMAT_SIZES.A4,
      title: options.title?.trim() || "Document",
      author: options.author || "PDFly FLOW",
      date: new Date().toLocaleDateString(LOCALES[language] ?? LOCALES.fr, {
        day: "2-digit",
        month: "long",
        year: "numeric",
      }),
      pageCount: source.getPageCount(),
    });
  }
  if (targetSize) {
    for (const sourcePage of source.getPages()) {
      const embedded = await out.embedPage(sourcePage as PDFPage);
      const page = out.addPage(targetSize);
      const scale = Math.min(targetSize[0] / embedded.width, targetSize[1] / embedded.height);
      page.drawPage(embedded, {
        x: (targetSize[0] - embedded.width * scale) / 2,
        y: (targetSize[1] - embedded.height * scale) / 2,
        xScale: scale,
        yScale: scale,
      });
    }
  } else {
    const copied = await out.copyPages(source, source.getPageIndices());
    copied.forEach((p) => out.addPage(p));
  }
  return out.save();
}
