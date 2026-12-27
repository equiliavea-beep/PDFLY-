import { LocalStorageDriver } from "./local";
import { S3StorageDriver } from "./s3";
import type { StorageDriver } from "./types";

export * from "./types";
export * from "./tokens";
export { LocalStorageDriver } from "./local";
export { S3StorageDriver, type S3StorageOptions } from "./s3";

export interface StorageEnv {
  STORAGE_DRIVER?: string;
  STORAGE_LOCAL_DIR?: string;
  API_PUBLIC_URL?: string;
  STORAGE_SIGNING_SECRET?: string;
  S3_ENDPOINT?: string;
  S3_PUBLIC_ENDPOINT?: string;
  S3_REGION?: string;
  S3_BUCKET?: string;
  S3_ACCESS_KEY_ID?: string;
  S3_SECRET_ACCESS_KEY?: string;
  S3_FORCE_PATH_STYLE?: string;
}

/** Construit le driver de stockage à partir des variables d'environnement. */
export function createStorageFromEnv(env: StorageEnv): StorageDriver {
  const driver = (env.STORAGE_DRIVER || "local").toLowerCase();
  if (driver === "s3") {
    if (!env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) {
      throw new Error("Configuration S3 incomplète : S3_BUCKET, S3_ACCESS_KEY_ID et S3_SECRET_ACCESS_KEY sont requis.");
    }
    return new S3StorageDriver({
      endpoint: env.S3_ENDPOINT || undefined,
      publicEndpoint: env.S3_PUBLIC_ENDPOINT || undefined,
      region: env.S3_REGION || "us-east-1",
      bucket: env.S3_BUCKET,
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      forcePathStyle: (env.S3_FORCE_PATH_STYLE ?? "true").toLowerCase() !== "false",
    });
  }
  if (driver === "local") {
    const secret = env.STORAGE_SIGNING_SECRET || "";
    if (!env.API_PUBLIC_URL) throw new Error("API_PUBLIC_URL requis avec STORAGE_DRIVER=local.");
    return new LocalStorageDriver({
      directory: env.STORAGE_LOCAL_DIR || ".storage",
      apiPublicUrl: `${env.API_PUBLIC_URL.replace(/\/+$/, "")}/api/v1`,
      signingSecret: secret,
    });
  }
  throw new Error(`STORAGE_DRIVER inconnu : ${driver}`);
}
