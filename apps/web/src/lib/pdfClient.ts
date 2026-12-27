import { PDFDocument, degrees, rgb, StandardFonts } from "pdf-lib";

export type ToolId =
  | "merge" | "split" | "compress" | "rotate" | "delete-pages"
  | "images-to-pdf" | "pdf-to-images" | "watermark" | "numbering"
  | "organize" | "protect" | "sign" | "layout" | "image-watermark"
  | "selective-rotate" | "advanced-format" | "multi-signature" | "encadrement" | "compare" | "workflow";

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

  if (toolId === "merge") {
    if (files.length < 2) throw new Error("Sélectionnez au moins deux PDF à fusionner.");
    const merged = await PDFDocument.create();
    for (const f of files) {
      const src = await PDFDocument.load(await fileToBytes(f));
      const copied = await merged.copyPages(src, src.getPageIndices());
      copied.forEach((p) => merged.addPage(p));
    }
    const bytes = await merged.save();
    return { blob: new Blob([bytes], { type: "application/pdf" }), filename: "fusion.pdf", pages: merged.getPageCount() };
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
    return { blob: new Blob([bytes], { type: "application/pdf" }), filename: "extrait.pdf", pages: out.getPageCount() };
  }

  if (toolId === "rotate" || toolId === "selective-rotate") {
    const src = await PDFDocument.load(await fileToBytes(first));
    const angle = Number(options.angle || 90);
    const max = src.getPageCount();
    const selected = options.ranges ? parseRanges(String(options.ranges), max) : Array.from({ length: max }, (_, i) => i + 1);
    const selectedSet = new Set(selected);
    src.getPages().forEach((page, idx) => {
      if (selectedSet.has(idx + 1)) page.setRotation(degrees(((page.getRotation().angle || 0) + angle) % 360));
    });
    const bytes = await src.save();
    return { blob: new Blob([bytes], { type: "application/pdf" }), filename: toolId === "rotate" ? "rotation.pdf" : "rotation-selective.pdf", pages: max };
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
    return { blob: new Blob([bytes], { type: "application/pdf" }), filename: "sans-pages.pdf", pages: out.getPageCount() };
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
    return { blob: new Blob([out], { type: "application/pdf" }), filename: "images.pdf", pages: pdf.getPageCount() };
  }

  if (toolId === "compress") {
    const src = await PDFDocument.load(await fileToBytes(first), { updateMetadata: false });
    const bytes = await src.save({ useObjectStreams: true, addDefaultPage: false, objectsPerTick: 50 });
    const original = first.size;
    const saved = original - bytes.byteLength;
    const note = saved > 0
      ? `Compression appliquée : -${((saved / original) * 100).toFixed(1)}% (${(original/1024/1024).toFixed(2)} Mo → ${(bytes.byteLength/1024/1024).toFixed(2)} Mo).`
      : "Fichier déjà optimisé : le moteur a réécrit la structure, mais la taille n'a pas diminué davantage.";
    return { blob: new Blob([bytes], { type: "application/pdf" }), filename: "compresse.pdf", pages: src.getPageCount(), note };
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
    return { blob: new Blob([bytes], { type: "application/pdf" }), filename: "filigrane.pdf", pages: pages.length };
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
    return { blob: new Blob([bytes], { type: "application/pdf" }), filename: "numerote.pdf", pages: pages.length };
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
    return { blob: new Blob([bytes], { type: "application/pdf" }), filename: "organise.pdf", pages: out.getPageCount() };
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
    return { blob: new Blob([bytes], { type: "application/pdf" }), filename: "signe.pdf", pages: src.getPageCount(), note: "Signature visuelle appliquée (non certifiée)." };
  }

  throw new Error("Cet outil n'est pas encore disponible en mode local. Il sera activé dès que son moteur sera prêt.");
}

export { downloadBlob };