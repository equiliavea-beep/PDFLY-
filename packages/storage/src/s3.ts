import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { ObjectHead, SignedDownload, SignedUpload, StorageDriver } from "./types";
import { sanitizeDownloadFilename } from "./tokens";

export interface S3StorageOptions {
  /** Endpoint utilisé par l'API/le worker pour les opérations serveur (ex. http://minio:9000 en Docker). */
  endpoint?: string;
  /**
   * Endpoint public utilisé uniquement pour signer les URLs remises au navigateur
   * (ex. https://storage.example.com ou http://localhost:9000). Par défaut : `endpoint`.
   */
  publicEndpoint?: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
}

/** Stockage S3-compatible privé (AWS S3, MinIO, Scaleway, OVH…) avec URLs présignées. */
export class S3StorageDriver implements StorageDriver {
  private readonly client: S3Client;
  private readonly signer: S3Client;
  private readonly bucket: string;

  constructor(options: S3StorageOptions) {
    this.bucket = options.bucket;
    const credentials = { accessKeyId: options.accessKeyId, secretAccessKey: options.secretAccessKey };
    this.client = new S3Client({
      region: options.region,
      endpoint: options.endpoint || undefined,
      forcePathStyle: options.forcePathStyle ?? true,
      credentials,
    });
    // Client dédié à la signature des URLs navigateur : même bucket/identifiants, mais hôte public.
    const publicEndpoint = options.publicEndpoint?.trim();
    this.signer = publicEndpoint && publicEndpoint !== options.endpoint
      ? new S3Client({
          region: options.region,
          endpoint: publicEndpoint,
          forcePathStyle: options.forcePathStyle ?? true,
          credentials,
        })
      : this.client;
  }

  async putObject(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }),
    );
  }

  async getObject(key: string): Promise<Buffer> {
    const result = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    if (!result.Body) throw new Error("Objet vide ou introuvable.");
    const bytes = await result.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  async headObject(key: string): Promise<ObjectHead | null> {
    try {
      const result = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return { size: Number(result.ContentLength ?? 0), contentType: result.ContentType };
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
      if (status === 404 || (error as { name?: string }).name === "NotFound") return null;
      throw error;
    }
  }

  async deleteObject(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async createUploadUrl(args: { key: string; contentType: string; contentLength: number; expiresIn: number; userId: string }): Promise<SignedUpload> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: args.key,
      ContentType: args.contentType,
      ContentLength: args.contentLength,
    });
    const url = await getSignedUrl(this.signer, command, { expiresIn: args.expiresIn });
    return {
      url,
      method: "PUT",
      headers: { "Content-Type": args.contentType, "Content-Length": String(args.contentLength) },
      key: args.key,
      expiresIn: args.expiresIn,
    };
  }

  async createDownloadUrl(args: { key: string; expiresIn: number; filename?: string }): Promise<SignedDownload> {
    const filename = sanitizeDownloadFilename(args.filename ?? "document.pdf");
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: args.key,
      ResponseContentDisposition: `attachment; filename="${filename}"`,
      ResponseContentType: "application/pdf",
    });
    const url = await getSignedUrl(this.signer, command, { expiresIn: args.expiresIn });
    return { url, expiresIn: args.expiresIn };
  }
}
