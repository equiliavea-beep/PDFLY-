import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts, degrees } from "pdf-lib";
import {
  FORMAT_SIZES,
  PdfEngineError,
  countPdfPages,
  extractPdfText,
  parsePageRanges,
  runTool,
  type EngineInput,
  type EngineOptions,
} from "@pdfly/pdf-engine";

// PNG 1x1 transparent valide.
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

async function makePdf(pages: number, label = "Page"): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const page = doc.addPage([595.28, 841.89]);
    page.drawText(`${label} ${i}`, { x: 50, y: 780, size: 18, font });
  }
  return doc.save();
}

function asInput(bytes: Uint8Array, name = "test.pdf", contentType = "application/pdf"): EngineInput {
  return { bytes, name, contentType };
}

async function expectEngineError(promise: Promise<unknown>, code: string, message?: RegExp): Promise<void> {
  try {
    await promise;
    expect.unreachable("une erreur PdfEngineError était attendue");
  } catch (error) {
    expect(error).toBeInstanceOf(PdfEngineError);
    expect((error as PdfEngineError).code).toBe(code);
    if (message) expect((error as PdfEngineError).message).toMatch(message);
  }
}

describe("moteur PDF — outils implémentés", () => {
  it("fusionne plusieurs PDF dans l'ordre fourni", async () => {
    const a = asInput(await makePdf(2, "A"), "a.pdf");
    const b = asInput(await makePdf(1, "B"), "b.pdf");
    const result = await runTool("merge", [a, b]);
    expect(result.mimeType).toBe("application/pdf");
    expect(result.filename).toBe("fusion.pdf");
    expect(result.pageCount).toBe(3);
    expect(await countPdfPages(result.bytes)).toBe(3);
    expect(Buffer.from(result.bytes.subarray(0, 5)).toString()).toBe("%PDF-");
  });

  it("refuse la fusion avec moins de deux fichiers ou un fichier corrompu", async () => {
    const a = asInput(await makePdf(1));
    await expectEngineError(runTool("merge", [a]), "INVALID_OPTIONS");
    await expectEngineError(runTool("merge", [a, asInput(Buffer.from("pas un pdf"), "bad.pdf")]), "INVALID_PDF", /corrompu|protégé/i);
  });

  it("divise un PDF selon les plages demandées", async () => {
    const input = asInput(await makePdf(5));
    const result = await runTool("split", [input], { ranges: "1-2,4" });
    expect(result.pageCount).toBe(3);
    expect(result.filename).toBe("extrait.pdf");
    const reloaded = await PDFDocument.load(result.bytes);
    expect(reloaded.getPageCount()).toBe(3);
    expect(reloaded.getPage(0).getRotation().angle).toBe(0);
    // Les pages conservées sont bien les pages 1, 2 et 4 du document source.
    const parsed = parsePageRanges("1-2,4", 5);
    expect(parsed).toEqual([1, 2, 4]);
  });

  it("refuse une division aux plages invalides", async () => {
    const input = asInput(await makePdf(3));
    await expectEngineError(runTool("split", [input], { ranges: "1-9" }), "INVALID_RANGE");
    await expectEngineError(runTool("split", [input], {}), "INVALID_RANGE");
  });

  it("compresse sans jamais agrandir le fichier", async () => {
    const input = asInput(await makePdf(4));
    const result = await runTool("compress", [input]);
    expect(result.pageCount).toBe(4);
    expect(result.bytes.byteLength).toBeLessThanOrEqual(input.bytes.byteLength);
    expect(result.notes.length).toBe(1);
    expect(result.notes[0]).toMatch(/Aucun gain possible|Taille réduite/);
  });

  it("fait pivoter toutes les pages de l'angle demandé", async () => {
    const input = asInput(await makePdf(2));
    const result = await runTool("rotate", [input], { angle: 90 });
    const reloaded = await PDFDocument.load(result.bytes);
    expect(reloaded.getPages().map((p) => p.getRotation().angle)).toEqual([90, 90]);
    const again = await runTool("rotate", [asInput(result.bytes)], { angle: 270 });
    const reloadedAgain = await PDFDocument.load(again.bytes);
    expect(reloadedAgain.getPage(0).getRotation().angle).toBe(0);
    await expectEngineError(runTool("rotate", [input], {}), "INVALID_OPTIONS");
  });

  it("supprime les pages sélectionnées sans jamais vider le document", async () => {
    const input = asInput(await makePdf(4));
    const result = await runTool("delete-pages", [input], { ranges: "2,4" });
    expect(result.pageCount).toBe(2);
    expect(result.filename).toBe("sans-pages.pdf");
    await expectEngineError(runTool("delete-pages", [input], { ranges: "1-4" }), "INVALID_RANGE", /toutes les pages/i);
  });

  it("convertit des images PNG/JPG en PDF (une page par image)", async () => {
    const png = { bytes: new Uint8Array(PNG_1X1), contentType: "image/png", name: "pixel.png" };
    const result = await runTool("images-to-pdf", [png, { ...png, name: "pixel2.png" }]);
    expect(result.pageCount).toBe(2);
    expect(result.filename).toBe("images.pdf");
    const bad = { bytes: Buffer.from("not-an-image"), contentType: "image/png", name: "bad.png" };
    await expectEngineError(runTool("images-to-pdf", [bad]), "INVALID_IMAGE");
    await expectEngineError(runTool("images-to-pdf", []), "INVALID_OPTIONS");
  });

  it("ajoute un filigrane texte sur toutes les pages", async () => {
    const input = asInput(await makePdf(3));
    const result = await runTool("watermark", [input], { watermarkText: "CONFIDENTIEL", watermarkOpacity: 0.3 });
    expect(result.pageCount).toBe(3);
    expect(result.filename).toBe("filigrane.pdf");
    expect(result.bytes.byteLength).not.toBe(input.bytes.byteLength);
    await expectEngineError(runTool("watermark", [input], {}), "INVALID_OPTIONS");
  });

  it("numérote les pages à partir du numéro de départ", async () => {
    const input = asInput(await makePdf(3));
    const result = await runTool("numbering", [input], { numberingStart: 5 });
    expect(result.pageCount).toBe(3);
    expect(result.filename).toBe("numerote.pdf");
    expect(result.bytes.byteLength).toBeGreaterThan(0);
  });

  it("réorganise les pages (doublons et omissions autorisés)", async () => {
    const input = asInput(await makePdf(3));
    const result = await runTool("organize", [input], { pageOrder: "3,1,1" });
    expect(result.pageCount).toBe(3);
    expect(result.filename).toBe("organise.pdf");
    await expectEngineError(runTool("organize", [input], { pageOrder: "2,9" }), "INVALID_RANGE");
  });

  it("appose une signature PNG sur la page demandée", async () => {
    const pdf = asInput(await makePdf(2), "contrat.pdf");
    const sig = asInput(new Uint8Array(PNG_1X1), "signature.png", "image/png");
    const result = await runTool("sign", [pdf, sig], { signPage: 2, signX: 0.5, signY: 0.1, signWidth: 0.25 });
    expect(result.pageCount).toBe(2);
    expect(result.filename).toBe("signe.pdf");
    await expectEngineError(runTool("sign", [pdf], { signPage: 1 }), "INVALID_OPTIONS");
    await expectEngineError(runTool("sign", [pdf, sig], { signPage: 5 }), "INVALID_OPTIONS", /n'existe pas/i);
    await expectEngineError(runTool("sign", [pdf, asInput(await makePdf(1), "faux.png", "image/png")], { signPage: 1 }), "INVALID_IMAGE");
  });

  it("ajoute une page de couverture avec un modèle et met les pages au format A4", async () => {
    const input = asInput(await makePdf(3, "Contenu"));
    const options: EngineOptions = { layout: "classique", format: "A4", language: "fr", title: "Rapport de test" };
    const result = await runTool("merge", [input, asInput(await makePdf(1, "Suite"))], options);
    // 4 pages de contenu + 1 page de couverture « classique ».
    expect(result.pageCount).toBe(5);
    const reloaded = await PDFDocument.load(result.bytes);
    expect(reloaded.getPageCount()).toBe(5);
    for (const page of reloaded.getPages()) {
      const { width, height } = page.getSize();
      expect(width).toBeCloseTo(FORMAT_SIZES.A4[0], 1);
      expect(height).toBeCloseTo(FORMAT_SIZES.A4[1], 1);
    }
    const extracted = await extractPdfText(result.bytes);
    expect(extracted.text).toContain("Rapport de test");
    expect(extracted.text).toContain("Contenu 1");
    expect(extracted.text).toContain("Suite 1");
  });

  it("conserve le format d'origine des pages quand seul un modèle est demandé", async () => {
    const input = asInput(await makePdf(2, "Original"));
    const result = await runTool("numbering", [input], { layout: "minimal", language: "en" });
    expect(result.pageCount).toBe(3);
    const reloaded = await PDFDocument.load(result.bytes);
    const cover = reloaded.getPage(0).getSize();
    expect(cover.width).toBeCloseTo(FORMAT_SIZES.A4[0], 1);
    // Les pages de contenu conservent leur taille d'origine (ici A4 par construction) et ne sont pas perdues.
    expect(reloaded.getPage(1).getSize().width).toBeCloseTo(FORMAT_SIZES.A4[0], 1);
  });

  it("signale explicitement les outils non implémentés", async () => {
    const input = asInput(await makePdf(1));
    await expectEngineError(runTool("pdf-to-images", [input]), "NOT_IMPLEMENTED");
    await expectEngineError(runTool("protect", [input]), "NOT_IMPLEMENTED");
  });

  it("extrait le texte d'un PDF généré (pdfjs-dist)", async () => {
    const pdf = await makePdf(2, "Bonjour PDFly");
    const extracted = await extractPdfText(pdf);
    expect(extracted.text).toContain("Bonjour PDFly 1");
    expect(extracted.text).toContain("Bonjour PDFly 2");
    expect(extracted.pageCount).toBe(2);
  });
});
