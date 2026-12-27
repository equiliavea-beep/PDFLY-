import type { PrismaClient } from "@prisma/client";
import { PdfEngineError, runTool, type EngineInput, type EngineOptions } from "@pdfly/pdf-engine";
import type { StorageDriver } from "@pdfly/storage";
import { getTool, type ToolId } from "@pdfly/shared";

export interface StoredInput {
  key: string;
  name: string;
  contentType: string;
  size: number;
}

export interface ProcessDocumentDeps {
  prisma: PrismaClient;
  storage: StorageDriver;
  log?: (level: "info" | "warn" | "error", message: string, meta?: Record<string, unknown>) => void;
}

export interface ProcessDocumentResult {
  documentId: string;
  status: "completed" | "failed";
  error?: string;
}

/**
 * Traite un document PDFly de bout en bout :
 * téléchargement des entrées → moteur PDF → dépôt du résultat → notification + activité.
 * Utilisé à l'identique par l'API (mode inline) et par le worker BullMQ.
 */
export async function processDocument(
  deps: ProcessDocumentDeps,
  documentId: string,
): Promise<ProcessDocumentResult> {
  const { prisma, storage } = deps;
  const log = deps.log ?? (() => undefined);
  const doc = await prisma.pdfDocument.findUnique({ where: { id: documentId } });
  if (!doc) {
    log("warn", "document.introuvable", { documentId });
    return { documentId, status: "failed", error: "Document introuvable." };
  }
  if (doc.status === "completed") {
    return { documentId, status: "completed" };
  }

  const tool = getTool(doc.toolId);
  if (!tool || !tool.implemented) {
    const message = "Cet outil n'est pas disponible.";
    await markFailed(prisma, doc, message);
    return { documentId, status: "failed", error: message };
  }

  await prisma.pdfDocument.update({
    where: { id: documentId },
    data: { status: "processing", startedAt: new Date(), errorMessage: null },
  });

  try {
    const rawInputs = Array.isArray(doc.inputs) ? (doc.inputs as unknown as StoredInput[]) : [];
    if (rawInputs.length === 0) {
      throw new PdfEngineError("INVALID_OPTIONS", "Aucun fichier source n'a été fourni.");
    }
    const engineInputs: EngineInput[] = [];
    for (const input of rawInputs) {
      const bytes = await storage.getObject(input.key);
      engineInputs.push({ bytes: new Uint8Array(bytes), contentType: input.contentType, name: input.name });
    }
    const storedOptions = (doc.options ?? {}) as EngineOptions;
    const options: EngineOptions = {
      ...storedOptions,
      title: storedOptions.title?.trim() || doc.originalName.replace(/\.[^.]+$/, "").slice(0, 120),
    };
    const result = await runTool(doc.toolId as ToolId, engineInputs, options);
    const resultKey = `users/${doc.userId}/results/${doc.id}/${result.filename}`;
    await storage.putObject(resultKey, Buffer.from(result.bytes), result.mimeType);
    const note = result.notes.join(" ").slice(0, 500) || null;

    await prisma.$transaction([
      prisma.pdfDocument.update({
        where: { id: doc.id },
        data: {
          status: "completed",
          resultKey,
          resultSize: result.bytes.byteLength,
          resultPages: result.pageCount,
          note,
          errorMessage: null,
          completedAt: new Date(),
        },
      }),
      prisma.notification.create({
        data: {
          userId: doc.userId,
          title: "Traitement terminé",
          message: `${doc.operation} · « ${doc.originalName} » est prêt à être téléchargé.`,
        },
      }),
      prisma.activityLog.create({
        data: {
          userId: doc.userId,
          action: "document.completed",
          toolId: doc.toolId,
          details: { documentId: doc.id, operation: doc.operation, pages: result.pageCount, size: result.bytes.byteLength },
        },
      }),
    ]);
    log("info", "document.termine", { documentId: doc.id, toolId: doc.toolId, pages: result.pageCount });
    return { documentId: doc.id, status: "completed" };
  } catch (error) {
    const isBusiness = error instanceof PdfEngineError;
    const message = isBusiness ? error.message : "Le traitement a échoué. Réessayez ou contactez le support.";
    await markFailed(prisma, doc, message);
    log("error", "document.echec", {
      documentId: doc.id,
      toolId: doc.toolId,
      code: isBusiness ? error.code : "INTERNAL",
      error: isBusiness ? error.message : String(error),
    });
    if (!isBusiness) throw error;
    return { documentId: doc.id, status: "failed", error: message };
  }
}

async function markFailed(
  prisma: PrismaClient,
  doc: { id: string; userId: string; originalName: string; operation: string; toolId: string },
  message: string,
): Promise<void> {
  await prisma.$transaction([
    prisma.pdfDocument.update({
      where: { id: doc.id },
      data: { status: "failed", errorMessage: message.slice(0, 500), completedAt: new Date() },
    }),
    prisma.notification.create({
      data: {
        userId: doc.userId,
        title: "Échec du traitement",
        message: `${doc.operation} · « ${doc.originalName} » : ${message}`,
      },
    }),
    prisma.activityLog.create({
      data: {
        userId: doc.userId,
        action: "document.failed",
        toolId: doc.toolId,
        details: { documentId: doc.id, error: message.slice(0, 300) },
      },
    }),
  ]);
}
