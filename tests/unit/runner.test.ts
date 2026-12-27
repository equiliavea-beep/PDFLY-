import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import type { PrismaClient } from "@prisma/client";
import { LocalStorageDriver } from "@pdfly/storage";
import { processDocument } from "@pdfly/runner";

const SECRET = "runner-test-signing-secret-0123456789";
const USER_ID = "11111111-1111-4111-8111-111111111111";
const DOC_ID = "22222222-2222-4222-8222-222222222222";

async function makePdf(pages: number): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const page = doc.addPage([595.28, 841.89]);
    page.drawText(`Document test page ${i}`, { x: 50, y: 760, size: 16, font });
  }
  return Buffer.from(await doc.save());
}

interface FakeDoc {
  id: string;
  userId: string;
  toolId: string;
  operation: string;
  originalName: string;
  status: string;
  inputs: unknown;
  options: unknown;
  resultKey?: string | null;
}

function createPrisma(doc: FakeDoc | null) {
  const state = {
    doc: doc ? { ...doc } : null,
    notifications: [] as Array<{ title: string; message: string }>,
    activities: [] as Array<{ action: string; toolId?: string; details?: unknown }>,
    updates: [] as Array<Record<string, unknown>>,
  };

  const prisma = {
    pdfDocument: {
      findUnique: async () => (state.doc ? { ...state.doc } : null),
      update: async ({ data }: { data: Record<string, unknown> }) => {
        state.updates.push(data);
        if (state.doc) Object.assign(state.doc, data);
        return state.doc;
      },
    },
    notification: {
      create: async ({ data }: { data: { title: string; message: string } }) => {
        state.notifications.push(data);
        return { id: "n1", ...data };
      },
    },
    activityLog: {
      create: async ({ data }: { data: { action: string; toolId?: string; details?: unknown } }) => {
        const { action, toolId, details } = data;
        state.activities.push({ action, toolId, details });
        return { id: "a1", action, toolId, details };
      },
    },
    $transaction: async (ops: Array<Promise<unknown>>) => Promise.all(ops),
  };

  return { prisma: prisma as unknown as PrismaClient, state };
}

describe("processDocument (@pdfly/runner)", () => {
  let dir: string;
  let storage: LocalStorageDriver;

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "pdfly-runner-test-"));
    storage = new LocalStorageDriver({ directory: dir, apiPublicUrl: "http://localhost:4000", signingSecret: SECRET });
  });

  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  it("traite un document de bout en bout : stockage, résultat, notification, activité", async () => {
    const sourceKey = `users/${USER_ID}/src/33333333-3333-4333-8333-333333333333/source.pdf`;
    await storage.putObject(sourceKey, await makePdf(5), "application/pdf");

    const { prisma, state } = createPrisma({
      id: DOC_ID,
      userId: USER_ID,
      toolId: "split",
      operation: "Diviser PDF",
      originalName: "Rapport annuel.pdf",
      status: "pending",
      inputs: [{ key: sourceKey, name: "Rapport annuel.pdf", contentType: "application/pdf", size: 1000 }],
      options: { ranges: "1-2,4", layout: "none", format: "original", language: "fr" },
    });

    const result = await processDocument({ prisma, storage }, DOC_ID);
    expect(result).toEqual({ documentId: DOC_ID, status: "completed" });
    expect(state.doc?.status).toBe("completed");
    expect(state.doc?.resultKey).toBe(`users/${USER_ID}/results/${DOC_ID}/extrait.pdf`);

    // Le résultat est réellement stocké et lisible comme PDF.
    const stored = await storage.getObject(state.doc!.resultKey!);
    const reloaded = await PDFDocument.load(stored);
    expect(reloaded.getPageCount()).toBe(3);

    // Les métadonnées sont enregistrées dans la même transaction que la notification et l'activité.
    const completedUpdate = state.updates.find((u) => u.status === "completed")!;
    expect(completedUpdate).toMatchObject({ status: "completed", resultPages: 3, errorMessage: null });
    expect(completedUpdate.resultSize).toBe(stored.byteLength);
    expect(state.notifications).toHaveLength(1);
    expect(state.notifications[0]!.title).toBe("Traitement terminé");
    expect(state.notifications[0]!.message).toContain("Rapport annuel.pdf");
    expect(state.activities).toHaveLength(1);
    expect(state.activities[0]).toMatchObject({ action: "document.completed", toolId: "split" });
  });

  it("passe le titre du document au moteur lorsque les options n'en fournissent pas", async () => {
    const sourceKey = `users/${USER_ID}/src/33333333-3333-4333-8333-333333333333/source.pdf`;
    await storage.putObject(sourceKey, await makePdf(2), "application/pdf");
    const { prisma, state } = createPrisma({
      id: DOC_ID,
      userId: USER_ID,
      toolId: "numbering",
      operation: "Numérotation",
      originalName: "Mon document.pdf",
      status: "pending",
      inputs: [{ key: sourceKey, name: "Mon document.pdf", contentType: "application/pdf", size: 1000 }],
      options: { numberingStart: 1 },
    });
    const result = await processDocument({ prisma, storage }, DOC_ID);
    expect(result.status).toBe("completed");
    const stored = await storage.getObject(state.doc!.resultKey!);
    expect(stored.byteLength).toBeGreaterThan(0);
  });

  it("marque le document en échec pour une erreur métier, sans relancer l'exception", async () => {
    const sourceKey = `users/${USER_ID}/src/33333333-3333-4333-8333-333333333333/source.pdf`;
    await storage.putObject(sourceKey, await makePdf(2), "application/pdf");
    const { prisma, state } = createPrisma({
      id: DOC_ID,
      userId: USER_ID,
      toolId: "split",
      operation: "Diviser PDF",
      originalName: "Petit.pdf",
      status: "pending",
      inputs: [{ key: sourceKey, name: "Petit.pdf", contentType: "application/pdf", size: 1000 }],
      options: { ranges: "1-8" },
    });
    const result = await processDocument({ prisma, storage }, DOC_ID);
    expect(result.status).toBe("failed");
    expect(result.error).toMatch(/n'existe pas/i);
    expect(state.doc?.status).toBe("failed");
    expect(state.doc?.resultKey).toBeUndefined();
    expect(state.notifications[0]!.title).toBe("Échec du traitement");
    expect(state.activities[0]).toMatchObject({ action: "document.failed" });
  });

  it("échoue proprement si un fichier source est introuvable dans le stockage", async () => {
    const { prisma, state } = createPrisma({
      id: DOC_ID,
      userId: USER_ID,
      toolId: "compress",
      operation: "Compresser PDF",
      originalName: "absent.pdf",
      status: "pending",
      inputs: [{ key: `users/${USER_ID}/src/33333333-3333-4333-8333-333333333333/absent.pdf`, name: "absent.pdf", contentType: "application/pdf", size: 1000 }],
      options: {},
    });
    // Erreur d'E/S non métier : processDocument marque le document en échec puis propage pour que la file puisse réessayer.
    await expect(processDocument({ prisma, storage }, DOC_ID)).rejects.toThrow();
    expect(state.doc?.status).toBe("failed");
    expect(state.activities[0]).toMatchObject({ action: "document.failed" });
  });

  it("ne retraite pas un document déjà terminé", async () => {
    const { prisma, state } = createPrisma({
      id: DOC_ID,
      userId: USER_ID,
      toolId: "merge",
      operation: "Fusionner PDF",
      originalName: "ok.pdf",
      status: "completed",
      inputs: [],
      options: {},
    });
    const result = await processDocument({ prisma, storage }, DOC_ID);
    expect(result).toEqual({ documentId: DOC_ID, status: "completed" });
    expect(state.updates).toHaveLength(0);
    expect(state.notifications).toHaveLength(0);
  });

  it("retourne failed sans exception si le document n'existe pas", async () => {
    const { prisma, state } = createPrisma(null);
    const result = await processDocument({ prisma, storage }, DOC_ID);
    expect(result).toEqual({ documentId: DOC_ID, status: "failed", error: "Document introuvable." });
    expect(state.notifications).toHaveLength(0);
  });

  it("refuse un outil non implémenté et journalise l'échec", async () => {
    const { prisma, state } = createPrisma({
      id: DOC_ID,
      userId: USER_ID,
      toolId: "protect",
      operation: "Protéger PDF",
      originalName: "secret.pdf",
      status: "pending",
      inputs: [],
      options: {},
    });
    const result = await processDocument({ prisma, storage }, DOC_ID);
    expect(result.status).toBe("failed");
    expect(result.error).toBe("Cet outil n'est pas disponible.");
    expect(state.activities[0]).toMatchObject({ action: "document.failed" });
  });
});
