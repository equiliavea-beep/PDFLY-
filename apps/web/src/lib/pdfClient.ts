import { PDFArray, PDFDocument, PDFName, PDFNumber, PDFRawStream, StandardFonts, degrees, rgb } from "pdf-lib";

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

type LayoutTemplate = "none" | "classique" | "editorial" | "minimal" | "corporate";
type PageFormat = "original" | "A4" | "A5" | "A3";
type DocLanguage = "fr" | "en" | "es";

const FORMAT_SIZES: Record<Exclude<PageFormat, "original">, [number, number]> = {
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
function sanitizeText(value: unknown): string {
  return String(value ?? "").replace(/[^\x20-\x7E\u00A0-\u00FF]/g, " ").replace(/\s+/g, " ").trim();
}
function wrapLines(text: string, font: any, size: number, maxWidth: number): string[] {
  const words = sanitizeText(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) > maxWidth && current) { lines.push(current); current = word; }
    else current = candidate;
  }
  if (current) lines.push(current);
  return lines.slice(0, 4);
}
async function applyLayoutClient(pdfBytes: Uint8Array, options: { layout?: LayoutTemplate; format?: PageFormat; language?: DocLanguage; title?: string }): Promise<Uint8Array> {
  const layout = options.layout ?? "none";
  const format = options.format ?? "original";
  const language = options.language ?? "fr";
  const hasCover = layout !== "none";
  const targetSize = format !== "original" ? FORMAT_SIZES[format] : null;
  if (!hasCover && !targetSize) return pdfBytes;
  const source = await PDFDocument.load(pdfBytes);
  const out = await PDFDocument.create();
  const copy = COPY[language] ?? COPY.fr;
  if (hasCover) {
    const size = targetSize ?? FORMAT_SIZES.A4;
    const page = out.addPage(size);
    const { width, height } = page.getSize();
    const bold = await out.embedFont(StandardFonts.HelveticaBold);
    const regular = await out.embedFont(StandardFonts.Helvetica);
    const margin = Math.max(48, width * 0.1);
    const usable = width - margin * 2;
    const titleSize = layout === "editorial" ? 34 : layout === "minimal" ? 24 : 30;
    const centered = layout !== "editorial" && layout !== "corporate";
    const title = sanitizeText(options.title?.trim() || "Document") || "Document";
    const titleLines = wrapLines(title, bold, titleSize, usable);
    const date = new Date().toLocaleDateString(LOCALES[language] ?? LOCALES.fr, { day: "2-digit", month: "long", year: "numeric" });
    const info = [`${copy.prepared} PDFly FLOW`, `${copy.date} ${date}`, `${copy.format} · ${source.getPageCount()} ${copy.pages}`];
    const ink = rgb(0.075, 0.09, 0.13); const accent = rgb(0.1, 0.57, 0.94); const muted = rgb(0.45, 0.48, 0.55); const white = rgb(1, 1, 1);
    if (layout === "corporate") {
      const band = Math.max(120, height * 0.18);
      page.drawRectangle({ x: 0, y: height - band, width, height: band, color: ink });
      let y = height - band / 2 - (titleLines.length * titleSize) / 2 + titleSize;
      for (const line of titleLines) { page.drawText(line, { x: margin, y, size: titleSize, font: bold, color: white }); y -= titleSize * 1.15; }
      let infoY = height - band - 48;
      for (const line of info) { page.drawText(sanitizeText(line), { x: margin, y: infoY, size: 11, font: regular, color: muted }); infoY -= 18; }
    } else {
      if (layout === "editorial") page.drawRectangle({ x: margin, y: height * 0.32, width: 3, height: height * 0.42, color: accent });
      let y = height * (layout === "minimal" ? 0.66 : 0.7);
      if (layout === "classique") page.drawRectangle({ x: width / 2 - 32, y: y + titleSize + 34, width: 64, height: 3, color: accent });
      if (layout === "minimal") page.drawRectangle({ x: margin, y: y + titleSize + 26, width: usable, height: 0.8, color: rgb(0.85, 0.87, 0.9) });
      const xFor = (text: string, size: number) => centered ? (width - bold.widthOfTextAtSize(text, size)) / 2 : margin + 18;
      for (const line of titleLines) { page.drawText(line, { x: xFor(line, titleSize), y, size: titleSize, font: bold, color: ink }); y -= titleSize * 1.15; }
      let infoY = y - 26;
      for (const line of info) { const clean = sanitizeText(line); const x = centered ? (width - regular.widthOfTextAtSize(clean, 11)) / 2 : margin + 18; page.drawText(clean, { x, y: infoY, size: 11, font: regular, color: muted }); infoY -= 18; }
    }
    const footer = sanitizeText(copy.footer);
    page.drawText(footer, { x: (width - regular.widthOfTextAtSize(footer, 9)) / 2, y: Math.max(36, height * 0.06), size: 9, font: regular, color: muted });
  }
  if (targetSize) {
    for (const sourcePage of source.getPages()) {
      const embedded = await out.embedPage(sourcePage);
      const page = out.addPage(targetSize);
      const scale = Math.min(targetSize[0] / embedded.width, targetSize[1] / embedded.height);
      page.drawPage(embedded, { x: (targetSize[0] - embedded.width * scale) / 2, y: (targetSize[1] - embedded.height * scale) / 2, xScale: scale, yScale: scale });
    }
  } else {
    const copied = await out.copyPages(source, source.getPageIndices());
    copied.forEach((p) => out.addPage(p));
  }
  return out.save();
}

function parseRanges(input: string, maxPage: number): number[] {
  const pages = new Set<number>();
  const parts = input.split(",").map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    if (part.includes("-")) {
      const [a, b] = part.split("-").map((n) => parseInt(n.trim(), 10));
      if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
      const start = Math.max(1, Math.min(a, b));
      const end = Math.min(maxPage, Math.max(a, b));
      for (let i = start; i <= end; i++) pages.add(i);
    } else {
      const n = parseInt(part, 10);
      if (Number.isFinite(n) && n >= 1 && n <= maxPage) pages.add(n);
    }
  }
  return Array.from(pages).sort((a, b) => a - b);
}

class ClientToolError extends Error {
  readonly isClientToolError = true;
  constructor(message: string) {
    super(message);
    this.name = "ClientToolError";
  }
}
function fail(message: string): never {
  throw new ClientToolError(message);
}

/** Traduit les erreurs techniques (pdf-lib, pdf.js) en messages compréhensibles. */
function friendlyPdfError(error: unknown): Error {
  if (error instanceof ClientToolError || (error as { isClientToolError?: boolean } | null)?.isClientToolError) {
    return error as Error;
  }
  const raw = error instanceof Error ? error.message : String(error ?? "");
  if (/encrypt|password/i.test(raw)) {
    return new ClientToolError("Ce PDF est protégé par un mot de passe ou chiffré. Retirez sa protection avant de l'utiliser avec cet outil.");
  }
  if (/no pdf header|invalid pdf|failed to parse|invalid object|expected .*pdf|xref|parse error|unbalanced|offset|invalid xref/i.test(raw)) {
    return new ClientToolError("Le fichier PDF semble corrompu ou illisible : il n'a pas pu être ouvert.");
  }
  if (/allocation|too large|out of memory|maximum call stack/i.test(raw)) {
    return new ClientToolError("Le fichier est trop volumineux pour être traité dans votre navigateur. Essayez avec un fichier plus léger ou sur un appareil plus puissant.");
  }
  if (/Failed to fetch dynamically imported module|dynamically imported module/i.test(raw)) {
    return new ClientToolError("Le moteur de conversion n'a pas pu être chargé. Vérifiez votre connexion puis réessayez.");
  }
  if (/[éèàçùêûôîÉÈÀ]/i.test(raw) || /PDF|image|page|fichier|signature/i.test(raw) === false) {
    return new ClientToolError(raw || "Une erreur est survenue pendant le traitement du fichier.");
  }
  return new ClientToolError("Le fichier n'a pas pu être traité : il est peut-être corrompu ou dans un format non pris en charge.");
}

async function loadPdfDocument(bytes: Uint8Array, updateMetadata = true): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes, { updateMetadata });
  } catch (error) {
    const raw = error instanceof Error ? error.message : "";
    if (/encrypt/i.test(raw)) {
      fail("Ce PDF est protégé par un mot de passe ou chiffré. Retirez sa protection avant de l'utiliser avec cet outil.");
    }
    fail("Le fichier PDF semble corrompu ou illisible : il n'a pas pu être ouvert.");
  }
}

type CompressionLevel = "light" | "balanced" | "strong";

const COMPRESSION_PRESETS: Record<Exclude<CompressionLevel, "light">, { quality: number; maxDimension: number; maxScale: number; label: string }> = {
  balanced: { quality: 0.72, maxDimension: 1800, maxScale: 0.85, label: "Équilibré" },
  strong: { quality: 0.5, maxDimension: 1200, maxScale: 0.6, label: "Fort" },
};

interface DecodedJpeg {
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
  dispose: () => void;
}

async function decodeJpeg(bytes: Uint8Array): Promise<DecodedJpeg> {
  const blob = new Blob([bytes as unknown as BlobPart], { type: "image/jpeg" });
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(blob);
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, width, height) => ctx.drawImage(bitmap, 0, 0, width, height),
      dispose: () => bitmap.close?.(),
    };
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Décodage JPEG impossible"));
      element.src = url;
    });
    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      draw: (ctx, width, height) => ctx.drawImage(img, 0, 0, width, height),
      dispose: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

async function encodeJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((result) => resolve(result), "image/jpeg", quality));
  if (!blob) throw new Error("Encodage JPEG impossible");
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Recompresse les images JPEG (DCTDecode, RVB 8 bits) intégrées au PDF.
 * Les images non décodables ou dont la recompression n'apporte rien sont laissées intactes.
 */
async function recompressEmbeddedJpegs(
  doc: PDFDocument,
  level: Exclude<CompressionLevel, "light">,
): Promise<{ count: number; bytesBefore: number; bytesAfter: number }> {
  const preset = COMPRESSION_PRESETS[level];
  let count = 0;
  let bytesBefore = 0;
  let bytesAfter = 0;
  const entries = doc.context.enumerateIndirectObjects();
  for (const [ref, obj] of entries) {
    if (!(obj instanceof PDFRawStream)) continue;
    const dict = obj.dict;
    const subtype = dict.get(PDFName.of("Subtype"));
    if (!(subtype instanceof PDFName) || subtype.decodeText() !== "Image") continue;
    const filter = dict.get(PDFName.of("Filter"));
    if (!(filter instanceof PDFName) || filter.decodeText() !== "DCTDecode") continue;
    const colorSpace = dict.get(PDFName.of("ColorSpace"));
    if (!(colorSpace instanceof PDFName) || colorSpace.decodeText() !== "DeviceRGB") continue;
    if (dict.has(PDFName.of("Decode"))) continue;
    const widthObj = dict.get(PDFName.of("Width"));
    const heightObj = dict.get(PDFName.of("Height"));
    const width = widthObj instanceof PDFNumber ? widthObj.asNumber() : 0;
    const height = heightObj instanceof PDFNumber ? heightObj.asNumber() : 0;
    if (!width || !height || width > 12000 || height > 12000) continue;
    const original = obj.contents;
    if (original.length < 20 * 1024) continue;
    let decoded: DecodedJpeg | null = null;
    try {
      decoded = await decodeJpeg(original);
      const scale = Math.min(1, preset.maxScale, preset.maxDimension / Math.max(decoded.width, decoded.height));
      const outWidth = Math.max(1, Math.round(decoded.width * scale));
      const outHeight = Math.max(1, Math.round(decoded.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = outWidth;
      canvas.height = outHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;
      decoded.draw(ctx, outWidth, outHeight);
      const encoded = await encodeJpeg(canvas, preset.quality);
      if (encoded.length >= original.length * 0.92) continue;
      const newDict = dict.clone(doc.context);
      newDict.set(PDFName.of("Width"), PDFNumber.of(outWidth));
      newDict.set(PDFName.of("Height"), PDFNumber.of(outHeight));
      newDict.set(PDFName.of("Length"), PDFNumber.of(encoded.length));
      newDict.delete(PDFName.of("DecodeParms"));
      doc.context.assign(ref, PDFRawStream.of(newDict, encoded));
      count += 1;
      bytesBefore += original.length;
      bytesAfter += encoded.length;
    } catch {
      /* image non décodable : on la conserve telle quelle */
    } finally {
      decoded?.dispose();
    }
  }
  return { count, bytesBefore, bytesAfter };
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} Mo`;
  return `${(bytes / 1024).toFixed(0)} Ko`;
}

function toPdfBlob(bytes: Uint8Array): Blob {
  return new Blob([bytes as unknown as BlobPart], { type: "application/pdf" });
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function fileToBytes(file: File): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

export async function processPdfClient(opts: {
  toolId: string;
  files: File[];
  options: Record<string, any>;
  maxPages?: number;
  planName?: string;
}): Promise<{ blob: Blob; filename: string; pages?: number; note?: string }> {
  const { toolId, files, options, maxPages, planName } = opts;
  const first = files[0];
  if (!first) throw new Error("Aucun fichier fourni.");

  try {
    // Contrôle de la limite de pages par fichier selon le plan de l'utilisateur.
    if (maxPages && maxPages > 0) {
      let totalPages = 0;
      if (toolId === "images-to-pdf") {
        totalPages = files.length;
      } else {
        for (const file of files) {
          const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
          if (!isPdf) continue;
          const doc = await loadPdfDocument(new Uint8Array(await file.arrayBuffer()));
          totalPages += doc.getPageCount();
        }
      }
      if (totalPages > maxPages) {
        fail(
          `Le document contient ${totalPages} page(s), au-delà de la limite de ${maxPages.toLocaleString("fr-FR")} pages par fichier${planName ? ` du plan ${planName}` : ""}. Passez à un plan supérieur pour traiter ce fichier.`,
        );
      }
    }

    const result = await processPdfClientCore({ toolId, files, options });
    const layout = (options.layout || "none") as LayoutTemplate;
    const format = (options.format || "original") as PageFormat;
    // La mise en page / conversion de format ne s'applique qu'aux résultats PDF (pas aux archives ZIP).
    const producesPdf = toolId !== "pdf-to-images";
    if (producesPdf && (layout !== "none" || format !== "original")) {
      const inputBytes = new Uint8Array(await result.blob.arrayBuffer());
      const laidOut = await applyLayoutClient(inputBytes, {
        layout,
        format,
        language: (options.language || "fr") as DocLanguage,
        title: options.title || result.filename.replace(/\.pdf$/i, ""),
      });
      return { ...result, blob: toPdfBlob(laidOut), pages: (await loadPdfDocument(laidOut)).getPageCount() };
    }
    return result;
  } catch (error) {
    throw friendlyPdfError(error);
  }
}

function crc32(buf: Uint8Array): number {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) { c ^= buf[i]!; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return ~c >>> 0;
}
function makeZip(files: { name: string; data: Uint8Array }[]): Blob {
  const enc = new TextEncoder();
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = f.data;
    const crc = crc32(data);
    const lh = new ArrayBuffer(30); const lv = new DataView(lh);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(8, 0, true); lv.setUint16(10, 0, true);
    lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true); lv.setUint16(26, name.length, true); lv.setUint16(28, 0, true);
    local.push(new Uint8Array(lh), name, data);
    const ch = new ArrayBuffer(46); const cv = new DataView(ch);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true); cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    central.push(new Uint8Array(ch), name);
    offset += 30 + name.length + data.length;
  }
  const centralSize = central.reduce((n, p) => n + p.length, 0);
  const eocd = new ArrayBuffer(22); const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true);
  return new Blob([...local, ...central, new Uint8Array(eocd)] as BlobPart[], { type: "application/zip" });
}

async function processPdfClientCore(opts: {
  toolId: string;
  files: File[];
  options: Record<string, any>;
}): Promise<{ blob: Blob; filename: string; pages?: number; note?: string }> {
  const { toolId, files, options } = opts;
  const first = files[0];
  if (!first) throw new Error("Aucun fichier fourni.");

  if (toolId === "merge") {
    if (files.length < 2) throw new Error("Sélectionnez au moins deux PDF à fusionner.");
    const merged = await PDFDocument.create();
    for (const f of files) {
      const src = await loadPdfDocument(await fileToBytes(f));
      const copied = await merged.copyPages(src, src.getPageIndices());
      copied.forEach((p) => merged.addPage(p));
    }
    const bytes = await merged.save();
    return { blob: toPdfBlob(bytes), filename: "fusion.pdf", pages: merged.getPageCount() };
  }

  if (toolId === "split") {
    const src = await loadPdfDocument(await fileToBytes(first));
    const max = src.getPageCount();
    const ranges = String(options.ranges || `1-${max}`).trim();
    const pages = parseRanges(ranges, max);
    if (pages.length === 0) throw new Error("Plage de pages invalide. Exemple : 1-3,5");
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, pages.map((p) => p - 1));
    copied.forEach((p) => out.addPage(p));
    const bytes = await out.save();
    return { blob: toPdfBlob(bytes), filename: "extrait.pdf", pages: out.getPageCount() };
  }

  if (toolId === "rotate") {
    const src = await loadPdfDocument(await fileToBytes(first));
    const angle = Number(options.angle || 90);
    const max = src.getPageCount();
    const selected = options.ranges ? parseRanges(String(options.ranges), max) : Array.from({ length: max }, (_, i) => i + 1);
    const selectedSet = new Set(selected);
    src.getPages().forEach((page, idx) => {
      if (selectedSet.has(idx + 1)) page.setRotation(degrees(((page.getRotation().angle || 0) + angle) % 360));
    });
    const bytes = await src.save();
    return { blob: toPdfBlob(bytes), filename: "rotation.pdf", pages: max };
  }

  if (toolId === "delete-pages") {
    const src = await loadPdfDocument(await fileToBytes(first));
    const max = src.getPageCount();
    const toDelete = new Set(parseRanges(String(options.ranges || ""), max));
    if (toDelete.size === 0) throw new Error("Indiquez les pages à supprimer. Exemple : 2,4-5");
    if (toDelete.size >= max) throw new Error("Vous ne pouvez pas supprimer toutes les pages.");
    const keep = Array.from({ length: max }, (_, i) => i + 1).filter((p) => !toDelete.has(p));
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, keep.map((p) => p - 1));
    copied.forEach((p) => out.addPage(p));
    const bytes = await out.save();
    return { blob: toPdfBlob(bytes), filename: "sans-pages.pdf", pages: out.getPageCount() };
  }

  if (toolId === "images-to-pdf") {
    if (files.length === 0) throw new Error("Ajoutez au moins une image.");
    const pdf = await PDFDocument.create();
    for (const f of files) {
      const bytes = await fileToBytes(f);
      const isPng = f.type === "image/png" || f.name.toLowerCase().endsWith(".png");
      const img = isPng ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
      const page = pdf.addPage([img.width, img.height]);
      page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
    }
    const out = await pdf.save();
    return { blob: toPdfBlob(out), filename: "images.pdf", pages: pdf.getPageCount() };
  }

  if (toolId === "compress") {
    const level = (["light", "balanced", "strong"].includes(options.compressionLevel) ? options.compressionLevel : "balanced") as CompressionLevel;
    const originalBytes = await fileToBytes(first);
    const originalSize = originalBytes.byteLength;
    const src = await loadPdfDocument(originalBytes, false);
    const pageCount = src.getPageCount();

    let imagesRecompressed = 0;
    let imagesBytesBefore = 0;
    let imagesBytesAfter = 0;
    if (level !== "light") {
      const stats = await recompressEmbeddedJpegs(src, level);
      imagesRecompressed = stats.count;
      imagesBytesBefore = stats.bytesBefore;
      imagesBytesAfter = stats.bytesAfter;
    }

    let optimized: Uint8Array | null = null;
    try {
      optimized = await src.save({ useObjectStreams: true, addDefaultPage: false, objectsPerTick: 50 });
    } catch {
      optimized = null;
    }

    const candidate = optimized && optimized.byteLength < originalSize ? optimized : originalBytes;
    const saved = originalSize - candidate.byteLength;
    const label = level === "light" ? "structure seule, sans perte" : `niveau ${COMPRESSION_PRESETS[level].label}`;

    if (saved <= 0) {
      const imageDetail =
        level === "light"
          ? " Choisissez le niveau Équilibré ou Fort pour tenter de recompresser les images JPEG intégrées."
          : imagesRecompressed === 0
            ? " Aucune image JPEG RVB recompressable n'a été détectée dans ce document."
            : "";
      return {
        blob: toPdfBlob(originalBytes),
        filename: "compresse.pdf",
        pages: pageCount,
        note: `Fichier déjà optimisé : aucune réduction supplémentaire n'a été possible (${formatSize(originalSize)} conservés, fichier d'origine renvoyé sans modification).${imageDetail}`,
      };
    }

    const percent = ((saved / originalSize) * 100).toFixed(1);
    const imageInfo =
      level !== "light" && imagesRecompressed > 0
        ? ` ${imagesRecompressed} image(s) JPEG recompressée(s) (${formatSize(imagesBytesBefore)} → ${formatSize(imagesBytesAfter)}, compression avec légère perte). Le texte du PDF reste sélectionnable.`
        : level !== "light"
          ? " Aucune image JPEG RVB recompressable détectée : seule la structure a été optimisée."
          : " Optimisation sans perte de la structure uniquement.";
    const note = `Compression appliquée (${label}) : ${formatSize(originalSize)} → ${formatSize(candidate.byteLength)}, soit -${percent} %.${imageInfo}`;
    return { blob: toPdfBlob(candidate), filename: "compresse.pdf", pages: pageCount, note };
  }

  if (toolId === "watermark") {
    const src = await loadPdfDocument(await fileToBytes(first));
    const font = await src.embedFont(StandardFonts.HelveticaBold);
    const text = String(options.watermarkText || "CONFIDENTIEL").trim() || "CONFIDENTIEL";
    const opacity = Math.min(1, Math.max(0.05, Number(options.watermarkOpacity ?? 0.18)));
    const pages = src.getPages();
    for (const page of pages) {
      const { width, height } = page.getSize();
      const fontSize = Math.max(24, Math.min(width, height) / 6);
      const textWidth = font.widthOfTextAtSize(text, fontSize);
      page.drawText(text, {
        x: (width - textWidth) / 2,
        y: height / 2,
        size: fontSize,
        font,
        color: rgb(0.6, 0.6, 0.6),
        opacity,
        rotate: degrees(-35),
      });
    }
    const bytes = await src.save();
    return { blob: toPdfBlob(bytes), filename: "filigrane.pdf", pages: pages.length };
  }

  if (toolId === "numbering") {
    const src = await loadPdfDocument(await fileToBytes(first));
    const font = await src.embedFont(StandardFonts.Helvetica);
    const start = Math.max(1, parseInt(String(options.numberingStart || 1), 10) || 1);
    const pages = src.getPages();
    pages.forEach((page, i) => {
      const { width } = page.getSize();
      const label = String(start + i);
      const size = 10;
      const textWidth = font.widthOfTextAtSize(label, size);
      page.drawText(label, { x: (width - textWidth) / 2, y: 20, size, font, color: rgb(0.35, 0.35, 0.35) });
    });
    const bytes = await src.save();
    return { blob: toPdfBlob(bytes), filename: "numerote.pdf", pages: pages.length };
  }

  if (toolId === "organize") {
    const src = await loadPdfDocument(await fileToBytes(first));
    const max = src.getPageCount();
    const orderRaw = String(options.pageOrder || "").trim();
    const order = orderRaw ? parseRanges(orderRaw.replace(/,/g, ","), max) : Array.from({ length: max }, (_, i) => i + 1);
    // allow custom order including repeats; parseRanges unique-sorts, so parse manually
    const manual: number[] = [];
    for (const part of orderRaw.split(",").map(s=>s.trim()).filter(Boolean)) {
      const n = parseInt(part, 10);
      if (Number.isFinite(n) && n >= 1 && n <= max) manual.push(n);
    }
    const finalOrder = manual.length ? manual : order;
    if (finalOrder.length === 0) throw new Error("Ordre de pages invalide.");
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, finalOrder.map((p) => p - 1));
    copied.forEach((p) => out.addPage(p));
    const bytes = await out.save();
    return { blob: toPdfBlob(bytes), filename: "organise.pdf", pages: out.getPageCount() };
  }

  if (toolId === "sign") {
    const pdfFile = files.find((f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"));
    const imgFile = files.find((f) => f.type === "image/png" || f.name.toLowerCase().endsWith(".png"));
    if (!pdfFile || !imgFile) throw new Error("Fournissez le PDF et une signature PNG.");
    const src = await loadPdfDocument(await fileToBytes(pdfFile));
    const sigBytes = await fileToBytes(imgFile);
    const sig = await src.embedPng(sigBytes);
    const pageIndex = Math.max(1, Number(options.signPage || 1)) - 1;
    const page = src.getPages()[pageIndex] || src.getPages()[0];
    const { width, height } = page.getSize();
    const sigWidth = width * Math.min(0.8, Math.max(0.05, Number(options.signWidth ?? 0.28)));
    const scale = sigWidth / sig.width;
    const sigHeight = sig.height * scale;
    const x = width * Math.min(1, Math.max(0, Number(options.signX ?? 0.62)));
    const y = height * Math.min(1, Math.max(0, Number(options.signY ?? 0.08)));
    page.drawImage(sig, { x: Math.min(x, width - sigWidth), y: Math.min(y, height - sigHeight), width: sigWidth, height: sigHeight });
    const bytes = await src.save();
    return { blob: toPdfBlob(bytes), filename: "signe.pdf", pages: src.getPageCount(), note: "Signature visuelle appliquée (non certifiée)." };
  }

  if (toolId === "pdf-to-images") {
    const pdfjs: any = await import("pdfjs-dist/legacy/build/pdf.mjs");
    if (pdfjs.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
      try { pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString(); } catch { /* fallback: main-thread render */ }
    }
    const loadingTask = pdfjs.getDocument({ data: await fileToBytes(first), useSystemFonts: true, disableFontFace: true, isEvalSupported: false });
    const doc = await loadingTask.promise;
    const images: { name: string; data: Uint8Array }[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Impossible de créer le rendu image.");
      await page.render({ canvasContext: ctx as any, viewport }).promise;
      const dataUrl = canvas.toDataURL("image/png");
      const bin = atob(dataUrl.split(",")[1] || "");
      const bytes = new Uint8Array(bin.length);
      for (let j = 0; j < bin.length; j++) bytes[j] = bin.charCodeAt(j);
      images.push({ name: `page-${String(i).padStart(3, "0")}.png`, data: bytes });
      page.cleanup?.();
    }
    doc.destroy?.();
    return { blob: makeZip(images), filename: "images.zip", pages: images.length, note: `${images.length} page(s) exportée(s) en PNG (ZIP).` };
  }

  throw new Error("Cet outil n'est pas encore disponible en mode local. Il sera activé dès que son moteur sera prêt.");
}

export { downloadBlob };