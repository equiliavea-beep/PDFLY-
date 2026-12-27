export interface SignedUpload {
  url: string;
  method: "PUT";
  headers: Record<string, string>;
  key: string;
  expiresIn: number;
}

export interface SignedDownload {
  url: string;
  expiresIn: number;
}

export interface ObjectHead {
  size: number;
  contentType?: string;
}

/** Stockage objet privé : aucun objet n'est exposé publiquement. */
export interface StorageDriver {
  putObject(key: string, body: Buffer, contentType: string): Promise<void>;
  getObject(key: string): Promise<Buffer>;
  headObject(key: string): Promise<ObjectHead | null>;
  deleteObject(key: string): Promise<void>;
  createUploadUrl(args: { key: string; contentType: string; contentLength: number; expiresIn: number; userId: string }): Promise<SignedUpload>;
  createDownloadUrl(args: { key: string; expiresIn: number; filename?: string }): Promise<SignedDownload>;
}
