import { PdfEngineError } from "./errors";

export interface ExtractedText {
  text: string;
  pageCount: number;
  truncated: boolean;
}

interface PdfTextItem {
  str?: string;
  hasEOL?: boolean;
}

interface PdfJsPage {
  getTextContent(): Promise<{ items: PdfTextItem[] }>;
  cleanup?(): void;
}

interface PdfJsDocument {
  numPages: number;
  getPage(n: number): Promise<PdfJsPage>;
  destroy?(): Promise<void>;
}

interface PdfJsModule {
  getDocument(params: Record<string, unknown>): { promise: Promise<PdfJsDocument> };
}

let pdfjsPromise: Promise<PdfJsModule> | null = null;

/**
 * Charge le build legacy de pdf.js en ESM natif (compatible CommonJS).
 * Utilisé uniquement pour l'extraction de texte (PDFly AI).
 */
function loadPdfJs(): Promise<PdfJsModule> {
  if (!pdfjsPromise) {
    const dynamicImport = new Function("specifier", "return import(specifier)") as (specifier: string) => Promise<PdfJsModule>;
    pdfjsPromise = dynamicImport("pdfjs-dist/legacy/build/pdf.mjs");
  }
  return pdfjsPromise;
}

/** Extrait le texte d'un PDF (couche texte native, pas d'OCR). */
export async function extractPdfText(bytes: Uint8Array, maxChars = 60000): Promise<ExtractedText> {
  let doc: PdfJsDocument | null = null;
  try {
    const pdfjs = await loadPdfJs();
    doc = await pdfjs.getDocument({
      data: new Uint8Array(bytes),
      useSystemFonts: true,
      disableFontFace: true,
      isEvalSupported: false,
      verbosity: 0,
    }).promise;
    const parts: string[] = [];
    let length = 0;
    let truncated = false;
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
      const page = await doc.getPage(pageNumber);
      const content = await page.getTextContent();
      let pageText = "";
      for (const item of content.items) {
        if (typeof item.str !== "string") continue;
        pageText += item.str;
        pageText += item.hasEOL ? "\n" : " ";
      }
      const clean = pageText.replace(/[ \t]+\n/g, "\n").replace(/[ \t]{2,}/g, " ").trim();
      if (!clean) continue;
      const block = `\n\n--- Page ${pageNumber} ---\n${clean}`;
      if (length + block.length > maxChars) {
        parts.push(block.slice(0, Math.max(0, maxChars - length)));
        truncated = true;
        break;
      }
      parts.push(block);
      length += block.length;
      page.cleanup?.();
    }
    return { text: parts.join("").trim(), pageCount: doc.numPages, truncated };
  } catch (error) {
    if (error instanceof PdfEngineError) throw error;
    throw new PdfEngineError("PROCESSING_FAILED", "Impossible d'extraire le texte du PDF (fichier illisible ou protégé).");
  } finally {
    if (doc?.destroy) await doc.destroy().catch(() => undefined);
  }
}
