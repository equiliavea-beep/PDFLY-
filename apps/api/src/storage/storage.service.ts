import { Global, Injectable, Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { FilesController } from "./files.controller";
import {
  createStorageFromEnv,
  type ObjectHead,
  type SignedDownload,
  type SignedUpload,
  type StorageDriver,
} from "@pdfly/storage";

@Injectable()
export class StorageService implements StorageDriver {
  readonly driver: StorageDriver;
  readonly signingSecret: string;
  readonly signedUrlTtl: number;

  constructor(config: ConfigService) {
    this.driver = createStorageFromEnv({
      STORAGE_DRIVER: config.get<string>("STORAGE_DRIVER"),
      STORAGE_LOCAL_DIR: config.get<string>("STORAGE_LOCAL_DIR"),
      API_PUBLIC_URL: config.get<string>("API_PUBLIC_URL"),
      STORAGE_SIGNING_SECRET: config.get<string>("STORAGE_SIGNING_SECRET"),
      S3_ENDPOINT: config.get<string>("S3_ENDPOINT"),
      S3_PUBLIC_ENDPOINT: config.get<string>("S3_PUBLIC_ENDPOINT"),
      S3_REGION: config.get<string>("S3_REGION"),
      S3_BUCKET: config.get<string>("S3_BUCKET"),
      S3_ACCESS_KEY_ID: config.get<string>("S3_ACCESS_KEY_ID"),
      S3_SECRET_ACCESS_KEY: config.get<string>("S3_SECRET_ACCESS_KEY"),
      S3_FORCE_PATH_STYLE: String(config.get("S3_FORCE_PATH_STYLE") ?? "true"),
    });
    this.signingSecret = config.get<string>("STORAGE_SIGNING_SECRET") ?? "";
    this.signedUrlTtl = Number(config.get("SIGNED_URL_TTL_SECONDS") ?? 900);
  }

  get driverName(): string {
    return this.driver.constructor.name;
  }

  putObject(key: string, body: Buffer, contentType: string): Promise<void> {
    return this.driver.putObject(key, body, contentType);
  }
  getObject(key: string): Promise<Buffer> {
    return this.driver.getObject(key);
  }
  headObject(key: string): Promise<ObjectHead | null> {
    return this.driver.headObject(key);
  }
  deleteObject(key: string): Promise<void> {
    return this.driver.deleteObject(key);
  }
  createUploadUrl(args: { key: string; contentType: string; contentLength: number; expiresIn: number; userId: string }): Promise<SignedUpload> {
    return this.driver.createUploadUrl(args);
  }
  createDownloadUrl(args: { key: string; expiresIn: number; filename?: string }): Promise<SignedDownload> {
    return this.driver.createDownloadUrl(args);
  }
}

@Global()
@Module({
  controllers: [FilesController],
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
