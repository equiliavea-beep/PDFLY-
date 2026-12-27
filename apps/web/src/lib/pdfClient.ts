import { PDFDocument, degrees, rgb, StandardFonts } from "pdf-lib";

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
}): Promise<{ blob: Blob; filename: string; pages?: number; note?: string }> {
  const { toolId, files, options } = opts;
  const first = files[0];
  if (!first) throw new Error("Aucun fichier fourni.");

  const result = await processPdfClientCore({ toolId, files, options });
  const layout = (options.layout || "none") as LayoutTemplate;
  const format = (options.format || "original") as PageFormat;
  if (layout !== "none" || format !== "original") {
    const inputBytes = new Uint8Array(await result.blob.arrayBuffer());
    const laidOut = await applyLayoutClient(inputBytes, {
      layout,
      format,
      language: (options.language || "fr") as DocLanguage,
      title: options.title || result.filename.replace(/\.pdf$/i, ""),
    });
    return { ...result, blob: toPdfBlob(laidOut), pages: (await PDFDocument.load(laidOut)).getPageCount() };
  }
  return result;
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
      const src = await PDFDocument.load(await fileToBytes(f));
      const copied = await merged.copyPages(src, src.getPageIndices());
      copied.forEach((p) => merged.addPage(p));
    }
    const bytes = await merged.save();
    return { blob: toPdfBlob(bytes), filename: "fusion.pdf", pages: merged.getPageCount() };
  }

  if (toolId === "split") {
    const src = await PDFDocument.load(await fileToBytes(first));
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
    const src = await PDFDocument.load(await fileToBytes(first));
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
    const src = await PDFDocument.load(await fileToBytes(first));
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
    const src = await PDFDocument.load(await fileToBytes(first), { updateMetadata: false });
    const bytes = await src.save({ useObjectStreams: true, addDefaultPage: false, objectsPerTick: 50 });
    const original = first.size;
    const saved = original - bytes.byteLength;
    const note = saved > 0
      ? `Compression appliquée : -${((saved / original) * 100).toFixed(1)}% (${(original/1024/1024).toFixed(2)} Mo → ${(bytes.byteLength/1024/1024).toFixed(2)} Mo).`
      : "Fichier déjà optimisé : le moteur a réécrit la structure, mais la taille n'a pas diminué davantage.";
    return { blob: toPdfBlob(bytes), filename: "compresse.pdf", pages: src.getPageCount(), note };
  }

  if (toolId === "watermark") {
    const src = await PDFDocument.load(await fileToBytes(first));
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
    const src = await PDFDocument.load(await fileToBytes(first));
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
    const src = await PDFDocument.load(await fileToBytes(first));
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
    const src = await PDFDocument.load(await fileToBytes(pdfFile));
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