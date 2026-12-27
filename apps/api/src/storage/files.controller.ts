import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  PayloadTooLargeException,
  Put,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { verifyStorageToken } from "@pdfly/storage";
import { Public } from "../common/auth-user";
import { StorageService } from "./storage.service";

/**
 * Points d'entrée des URLs signées du driver de stockage local (dev / petits déploiements).
 * En production avec STORAGE_DRIVER=s3, les URLs présignées pointent directement vers S3/MinIO.
 */
@ApiExcludeController()
@Controller("files")
export class FilesController {
  constructor(private readonly storage: StorageService) {}

  @Public()
  @Put("upload")
  async upload(@Query("token") token: string, @Req() req: Request, @Res() res: Response): Promise<void> {
    const payload = verifyStorageToken(this.storage.signingSecret, token ?? "");
    if (!payload || payload.t !== "put") {
      throw new UnauthorizedException({ message: "Lien de téléversement invalide ou expiré.", code: "UPLOAD_URL_INVALID" });
    }
    const contentType = String(req.headers["content-type"] ?? "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (payload.ct && contentType !== payload.ct.toLowerCase()) {
      throw new BadRequestException({ message: "Type de contenu non conforme au lien signé.", code: "UPLOAD_CONTENT_TYPE" });
    }
    const max = payload.max && payload.max > 0 ? payload.max : 600 * 1024 * 1024;
    const declared = Number(req.headers["content-length"] ?? 0);
    if (Number.isFinite(declared) && declared > max) {
      throw new PayloadTooLargeException({ message: "Fichier trop volumineux.", code: "FILE_TOO_LARGE" });
    }

    const chunks: Buffer[] = [];
    let total = 0;
    let tooLarge = false;
    await new Promise<void>((resolve, reject) => {
      req.on("data", (chunk: Buffer) => {
        total += chunk.length;
        if (total > max) {
          tooLarge = true;
          return;
        }
        chunks.push(chunk);
      });
      req.on("end", () => resolve());
      req.on("error", (error) => reject(error));
    });
    if (tooLarge) {
      throw new PayloadTooLargeException({ message: "Fichier trop volumineux.", code: "FILE_TOO_LARGE" });
    }
    if (total === 0) {
      throw new BadRequestException({ message: "Fichier vide.", code: "EMPTY_FILE" });
    }
    await this.storage.putObject(payload.key, Buffer.concat(chunks), payload.ct || "application/octet-stream");
    res.status(200).json({ ok: true, key: payload.key, size: total });
  }

  @Public()
  @Get("download")
  async download(@Query("token") token: string, @Res() res: Response): Promise<void> {
    const payload = verifyStorageToken(this.storage.signingSecret, token ?? "");
    if (!payload || payload.t !== "get") {
      throw new UnauthorizedException({ message: "Lien de téléchargement invalide ou expiré.", code: "DOWNLOAD_URL_INVALID" });
    }
    let body: Buffer;
    try {
      body = await this.storage.getObject(payload.key);
    } catch {
      throw new NotFoundException({ message: "Fichier introuvable ou déjà supprimé.", code: "FILE_NOT_FOUND" });
    }
    const filename = payload.fn || "document.pdf";
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", String(body.byteLength));
    res.setHeader("Content-Disposition", `attachment; filename="${filename.replace(/[^\w.\-() ]+/g, "_")}"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.status(200).send(body);
  }
}
