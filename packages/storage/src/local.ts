import { promises as fs } from "fs";
import path from "path";
import type { ObjectHead, SignedDownload, SignedUpload, StorageDriver } from "./types";
import { sanitizeDownloadFilename, signStoragePayload } from "./tokens";

/**
 * Stockage local pour le développement sans MinIO/S3.
 * Les URLs signées pointent vers l'API (/files/upload et /files/download) avec
 * un jeton HMAC à durée limitée — jamais d'accès direct au dossier.
 */
export class LocalStorageDriver implements StorageDriver {
  private readonly root: string;
  private readonly baseUrl: string;
  private readonly secret: string;

  constructor(options: { directory: string; apiPublicUrl: string; signingSecret: string }) {
    if (!options.signingSecret || options.signingSecret.length < 16) {
      throw new Error("STORAGE_SIGNING_SECRET manquant ou trop court.");
    }
    this.root = path.resolve(options.directory);
    this.baseUrl = options.apiPublicUrl.replace(/\/+$/, "");
    this.secret = options.signingSecret;
  }

  private resolve(key: string): string {
    if (!key || key.includes("..") || path.isAbsolute(key) || key.includes("\\")) {
      throw new Error("Clé de stockage invalide.");
    }
    const resolved = path.resolve(this.root, key);
    const rootWithSep = this.root.endsWith(path.sep) ? this.root : this.root + path.sep;
    if (!resolved.startsWith(rootWithSep)) throw new Error("Clé de stockage hors périmètre.");
    return resolved;
  }

  async putObject(key: string, body: Buffer, _contentType: string): Promise<void> {
    const target = this.resolve(key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, body);
  }

  async getObject(key: string): Promise<Buffer> {
    return fs.readFile(this.resolve(key));
  }

  async headObject(key: string): Promise<ObjectHead | null> {
    try {
      const stat = await fs.stat(this.resolve(key));
      return { size: stat.size };
    } catch {
      return null;
    }
  }

  async deleteObject(key: string): Promise<void> {
    try {
      await fs.unlink(this.resolve(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }

  async createUploadUrl(args: { key: string; contentType: string; contentLength: number; expiresIn: number; userId: string }): Promise<SignedUpload> {
    const token = signStoragePayload(this.secret, {
      t: "put",
      key: args.key,
      exp: Math.floor(Date.now() / 1000) + args.expiresIn,
      ct: args.contentType,
      max: args.contentLength,
      uid: args.userId,
    });
    return {
      url: `${this.baseUrl}/files/upload?token=${encodeURIComponent(token)}`,
      method: "PUT",
      headers: { "Content-Type": args.contentType },
      key: args.key,
      expiresIn: args.expiresIn,
    };
  }

  async createDownloadUrl(args: { key: string; expiresIn: number; filename?: string }): Promise<SignedDownload> {
    const token = signStoragePayload(this.secret, {
      t: "get",
      key: args.key,
      exp: Math.floor(Date.now() / 1000) + args.expiresIn,
      fn: sanitizeDownloadFilename(args.filename ?? "document.pdf"),
    });
    return { url: `${this.baseUrl}/files/download?token=${encodeURIComponent(token)}`, expiresIn: args.expiresIn };
  }
}
