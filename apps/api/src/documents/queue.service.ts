import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Queue } from "bullmq";
import IORedis from "ioredis";
import { processDocument } from "@pdfly/runner";
import { PrismaService } from "../prisma/prisma.service";
import { StorageService } from "../storage/storage.service";

export type QueueMode = "bullmq" | "inline";

/**
 * File de traitement des documents.
 * - `bullmq` (production) : l'API publie un job, le worker dédié exécute le moteur PDF.
 * - `inline` (dev sans Redis) : le traitement s'exécute dans le processus API avec le même runner.
 */
@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  readonly mode: QueueMode;
  private readonly queue: Queue | null = null;
  private readonly connection: IORedis | null = null;
  private readonly queueName: string;

  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {
    const redisUrl = config.get<string>("REDIS_URL") ?? "";
    const configured = config.get<"bullmq" | "inline" | undefined>("QUEUE_DRIVER");
    this.queueName = config.get<string>("QUEUE_NAME") ?? "pdfly-jobs";
    const driver = configured ?? (redisUrl ? "bullmq" : "inline");
    if (driver === "bullmq") {
      if (!redisUrl) throw new Error("QUEUE_DRIVER=bullmq exige REDIS_URL.");
      this.mode = "bullmq";
      this.connection = new IORedis(redisUrl, { maxRetriesPerRequest: null, enableReadyCheck: false });
      this.connection.on("error", (error) => this.logger.warn(`Redis : ${error.message}`));
      this.queue = new Queue(this.queueName, { connection: this.connection });
    } else {
      this.mode = "inline";
      this.logger.warn("Traitement en mode inline (dev sans Redis). Utilisez BullMQ + worker en production.");
    }
  }

  async ping(): Promise<boolean> {
    if (!this.connection) return true;
    try {
      const result = await this.connection.ping();
      return result === "PONG";
    } catch {
      return false;
    }
  }

  async enqueue(documentId: string): Promise<void> {
    if (this.mode === "bullmq" && this.queue) {
      await this.queue.add(
        "process-document",
        { documentId },
        {
          jobId: documentId,
          attempts: 2,
          backoff: { type: "exponential", delay: 5000 },
          removeOnComplete: 200,
          removeOnFail: 500,
        },
      );
      return;
    }
    await processDocument(
      {
        prisma: this.prisma,
        storage: this.storage.driver,
        log: (level, message, meta) => {
          if (level === "error") this.logger.error(`${message} ${JSON.stringify(meta ?? {})}`);
          else this.logger.log(`${message} ${JSON.stringify(meta ?? {})}`);
        },
      },
      documentId,
    );
  }

  async onModuleDestroy(): Promise<void> {
    if (this.queue) await this.queue.close().catch(() => undefined);
    if (this.connection) this.connection.disconnect();
  }
}
