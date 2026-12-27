import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { PdfDocument, Prisma } from "@prisma/client";
import { countPdfPages, PdfEngineError } from "@pdfly/pdf-engine";
import { buildUserObjectKey, userOwnsKey, type ObjectHead } from "@pdfly/storage";
import {
  PLANS,
  checkPageLimit,
  getTool,
  validateToolOptions,
  type ToolOptions,
  type UploadUrlInput,
  type CreateJobInput,
  type DocumentStatus,
  type ToolId,
} from "@pdfly/shared";
import { ActivityService } from "../activity/activity.module";
import type { AuthUser } from "../common/auth-user";
import { EntitlementsService } from "../entitlements/entitlements.module";
import { PrismaService } from "../prisma/prisma.service";
import { StorageService } from "../storage/storage.service";
import { QueueService } from "./queue.service";

const UPLOAD_URL_TTL_SECONDS = 600;

export function normalizeContentType(raw: string): string {
  const value = String(raw ?? "").split(";")[0].trim().toLowerCase();
  if (value === "image/jpg" || value === "image/pjpeg") return "image/jpeg";
  return value;
}

export interface SerializedDocument {
  id: string;
  originalName: string;
  toolId: string;
  operation: string;
  status: DocumentStatus;
  fileSize: number;
  fileType: string;
  resultSize: number | null;
  resultPages: number | null;
  docLanguage: string | null;
  pageFormat: string | null;
  layoutTemplate: string | null;
  options: unknown;
  note: string | null;
  errorMessage: string | null;
  createdAt: string;
  completedAt: string | null;
  downloadUrl?: string;
}

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);
  private readonly runningInline = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly entitlements: EntitlementsService,
    private readonly activity: ActivityService,
    private readonly queue: QueueService,
  ) {}

  private serialize(doc: PdfDocument, downloadUrl?: string): SerializedDocument {
    return {
      id: doc.id,
      originalName: doc.originalName,
      toolId: doc.toolId,
      operation: doc.operation,
      status: doc.status as DocumentStatus,
      fileSize: doc.fileSize,
      fileType: doc.fileType,
      resultSize: doc.resultSize,
      resultPages: doc.resultPages,
      docLanguage: doc.docLanguage,
      pageFormat: doc.pageFormat,
      layoutTemplate: doc.layoutTemplate,
      options: doc.options,
      note: doc.note,
      errorMessage: doc.errorMessage,
      createdAt: doc.createdAt.toISOString(),
      completedAt: doc.completedAt ? doc.completedAt.toISOString() : null,
      ...(downloadUrl ? { downloadUrl } : {}),
    };
  }

  async createUploadUrl(user: AuthUser, input: UploadUrlInput) {
    const tool = getTool(input.toolId);
    if (!tool) throw new BadRequestException({ message: "Outil inconnu.", code: "TOOL_NOT_FOUND" });
    const contentType = normalizeContentType(input.contentType);
    await this.entitlements.assertUpload(user.id, tool, input.sizeBytes, contentType, input.filename);
    const key = buildUserObjectKey(user.id, input.filename);
    const signed = await this.storage.createUploadUrl({
      key,
      contentType,
      contentLength: input.sizeBytes,
      expiresIn: UPLOAD_URL_TTL_SECONDS,
      userId: user.id,
    });
    return {
      uploadUrl: signed.url,
      method: signed.method,
      headers: signed.headers,
      key: signed.key,
      expiresIn: signed.expiresIn,
      contentType,
    };
  }

  private validateInputsForTool(toolId: ToolId, inputs: CreateJobInput["inputs"]): void {
    const tool = getTool(toolId);
    if (!tool) throw new BadRequestException({ message: "Outil inconnu.", code: "TOOL_NOT_FOUND" });
    for (const input of inputs) {
      const ct = normalizeContentType(input.contentType);
      if (tool.id === "sign") {
        const isSignature = ct === "image/png" && /\.png$/i.test(input.name);
        const isPdf = ct === "application/pdf" && /\.pdf$/i.test(input.name);
        if (!isPdf && !isSignature) {
          throw new BadRequestException({ message: "Signer PDF attend un PDF et une signature PNG.", code: "INVALID_FILE_TYPE" });
        }
      } else if (!tool.accept.includes(ct)) {
        throw new BadRequestException({
          message: `Type de fichier non accepté pour « ${tool.name} ».`,
          code: "INVALID_FILE_TYPE",
        });
      } else if (ct === "application/pdf" && !/\.pdf$/i.test(input.name)) {
        throw new BadRequestException({ message: "L'extension du fichier ne correspond pas à un PDF.", code: "INVALID_FILE_TYPE" });
      } else if (ct !== "application/pdf" && !/\.(jpe?g|png)$/i.test(input.name)) {
        throw new BadRequestException({ message: "Image JPG ou PNG attendue.", code: "INVALID_FILE_TYPE" });
      }
    }
    if (tool.id === "sign") {
      if (inputs.length !== 2) {
        throw new BadRequestException({ message: "Fournissez le PDF puis l'image PNG de signature.", code: "INVALID_INPUT_COUNT" });
      }
      if (normalizeContentType(inputs[0].contentType) !== "application/pdf") {
        throw new BadRequestException({ message: "Le premier fichier doit être le PDF à signer.", code: "INVALID_INPUT_ORDER" });
      }
      return;
    }
    if (tool.input === "single" && inputs.length !== 1) {
      throw new BadRequestException({ message: `« ${tool.name} » attend un seul fichier PDF.`, code: "INVALID_INPUT_COUNT" });
    }
    if (tool.input === "multiple") {
      const min = tool.id === "merge" ? 2 : 1;
      if (inputs.length < min) {
        throw new BadRequestException({
          message: tool.id === "merge" ? "Sélectionnez au moins deux PDF à fusionner." : "Ajoutez au moins un fichier.",
          code: "INVALID_INPUT_COUNT",
        });
      }
    }
  }

  async createJob(user: AuthUser, input: CreateJobInput): Promise<SerializedDocument> {
    const tool = getTool(input.toolId);
    if (!tool) throw new BadRequestException({ message: "Outil inconnu.", code: "TOOL_NOT_FOUND" });
    await this.entitlements.assertToolAccess(user.id, tool);

    const optionErrors = validateToolOptions(tool.id, input.options);
    if (optionErrors.length > 0) {
      throw new BadRequestException({
        message: "Options invalides.",
        code: "INVALID_OPTIONS",
        errors: optionErrors.map((message) => ({ path: "options", message })),
      });
    }
    this.validateInputsForTool(tool.id, input.inputs);

    // 1) Propriété des objets + taille réelle côté stockage (jamais confiance au client).
    const verified: Array<{ key: string; name: string; contentType: string; size: number; head: ObjectHead }> = [];
    for (const item of input.inputs) {
      if (!userOwnsKey(user.id, item.key)) {
        throw new ForbiddenException({ message: "Fichier source non autorisé.", code: "SOURCE_KEY_FORBIDDEN" });
      }
      const contentType = normalizeContentType(item.contentType);
      const head = await this.storage.headObject(item.key);
      if (!head || head.size <= 0) {
        throw new BadRequestException({
          message: `Le fichier « ${item.name} » n'a pas été téléversé ou son lien a expiré.`,
          code: "SOURCE_NOT_UPLOADED",
        });
      }
      verified.push({ key: item.key, name: item.name, contentType, size: head.size, head });
    }

    // 2) Plan + taille + quota mensuel.
    const state = await this.entitlements.assertJob(
      user.id,
      tool,
      verified.map((v) => v.size),
    );
    const limits = PLANS[state.plan].limits;

    // 3) Contrôle du nombre de pages (limite du plan) sur chaque PDF source.
    let totalPages = 0;
    for (const item of verified) {
      let pages = 1;
      if (item.contentType === "application/pdf") {
        try {
          const bytes = await this.storage.getObject(item.key);
          pages = await countPdfPages(new Uint8Array(bytes));
        } catch (error) {
          if (error instanceof PdfEngineError) {
            throw new BadRequestException({ message: error.message, code: error.code });
          }
          throw new BadRequestException({ message: `Impossible de lire « ${item.name} ».`, code: "INVALID_PDF" });
        }
        const pageDecision = checkPageLimit(pages, limits);
        if (!pageDecision.allowed) {
          throw new ForbiddenException({ message: pageDecision.message, code: pageDecision.code });
        }
      }
      totalPages += pages;
    }
    if (totalPages > 10000) {
      throw new BadRequestException({ message: "Le traitement dépasse la limite de 10 000 pages.", code: "TOO_MANY_PAGES" });
    }

    const storedOptions: ToolOptions = input.options;
    const totalSize = verified.reduce((sum, item) => sum + item.size, 0);
    const doc = await this.prisma.pdfDocument.create({
      data: {
        userId: user.id,
        originalName: verified[0].name.slice(0, 255),
        toolId: tool.id,
        operation: tool.name,
        status: "pending",
        inputs: verified.map((v) => ({ key: v.key, name: v.name, contentType: v.contentType, size: v.size })),
        fileSize: totalSize,
        fileType: verified[0].contentType,
        options: storedOptions as unknown as Prisma.InputJsonValue,
        docLanguage: storedOptions.language,
        pageFormat: storedOptions.format !== "original" ? storedOptions.format : null,
        layoutTemplate: storedOptions.layout !== "none" ? storedOptions.layout : null,
      },
    });
    await this.activity.log({
      userId: user.id,
      action: "document.created",
      toolId: tool.id,
      details: { documentId: doc.id, files: verified.length, size: totalSize, plan: state.plan },
    });

    try {
      await this.queue.enqueue(doc.id);
    } catch (error) {
      this.logger.error(`Mise en file impossible pour ${doc.id} : ${String(error)}`);
      await this.prisma.pdfDocument
        .update({
          where: { id: doc.id },
          data: { status: "failed", errorMessage: "Le service de traitement est momentanément indisponible." },
        })
        .catch(() => undefined);
      throw new ServiceUnavailableException({
        message: "Le service de traitement est momentanément indisponible. Réessayez dans quelques instants.",
        code: "PROCESSING_UNAVAILABLE",
      });
    }

    // En mode BullMQ le document est encore "pending" : le worker met à jour le statut.
    const fresh = await this.prisma.pdfDocument.findUnique({ where: { id: doc.id } });
    return this.serialize(fresh ?? doc);
  }

  async list(
    userId: string,
    query: { limit?: number; offset?: number; status?: string; toolId?: string; q?: string },
  ): Promise<{ items: SerializedDocument[]; total: number; limit: number; offset: number }> {
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const offset = Math.max(query.offset ?? 0, 0);
    const where: Prisma.PdfDocumentWhereInput = { userId };
    if (query.status && ["pending", "processing", "completed", "failed"].includes(query.status)) {
      where.status = query.status as DocumentStatus;
    }
    if (query.toolId && getTool(query.toolId)) where.toolId = query.toolId;
    if (query.q && query.q.trim()) where.originalName = { contains: query.q.trim().slice(0, 100), mode: "insensitive" };
    const [items, total] = await Promise.all([
      this.prisma.pdfDocument.findMany({ where, orderBy: { createdAt: "desc" }, take: limit, skip: offset }),
      this.prisma.pdfDocument.count({ where }),
    ]);
    return { items: items.map((d) => this.serialize(d)), total, limit, offset };
  }

  private async findOwned(user: AuthUser, id: string): Promise<PdfDocument> {
    const doc = await this.prisma.pdfDocument.findUnique({ where: { id } });
    if (!doc || (doc.userId !== user.id && user.role !== "admin")) {
      throw new NotFoundException({ message: "Document introuvable.", code: "DOCUMENT_NOT_FOUND" });
    }
    return doc;
  }

  async get(user: AuthUser, id: string): Promise<SerializedDocument> {
    const doc = await this.findOwned(user, id);
    if (doc.status !== "completed" || !doc.resultKey) return this.serialize(doc);
    const signed = await this.storage.createDownloadUrl({
      key: doc.resultKey,
      expiresIn: this.storage.signedUrlTtl,
      filename: doc.resultKey.split("/").pop() ?? "resultat.pdf",
    });
    return this.serialize(doc, signed.url);
  }

  async getDownloadUrl(user: AuthUser, id: string): Promise<{ url: string; filename: string; expiresIn: number }> {
    const doc = await this.findOwned(user, id);
    if (doc.status !== "completed" || !doc.resultKey) {
      throw new BadRequestException({ message: "Le document n'est pas encore prêt.", code: "DOCUMENT_NOT_READY" });
    }
    const filename = doc.resultKey.split("/").pop() ?? "resultat.pdf";
    const signed = await this.storage.createDownloadUrl({
      key: doc.resultKey,
      expiresIn: this.storage.signedUrlTtl,
      filename,
    });
    return { url: signed.url, filename, expiresIn: signed.expiresIn };
  }

  async remove(user: AuthUser, id: string): Promise<{ success: true }> {
    const doc = await this.findOwned(user, id);
    const inputs = Array.isArray(doc.inputs) ? (doc.inputs as unknown as Array<{ key?: string }>) : [];
    const keys = [...inputs.map((i) => i.key).filter((k): k is string => typeof k === "string"), doc.resultKey].filter(
      (k): k is string => Boolean(k),
    );
    await Promise.all(keys.map((key) => this.storage.deleteObject(key).catch(() => undefined)));
    await this.prisma.pdfDocument.delete({ where: { id: doc.id } });
    await this.activity.log({ userId: user.id, action: "document.deleted", toolId: doc.toolId, details: { documentId: doc.id } });
    return { success: true };
  }
}
