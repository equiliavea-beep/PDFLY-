import { existsSync } from "fs";
import { resolve } from "path";
import { PrismaClient } from "@prisma/client";
import { Worker } from "bullmq";
import IORedis from "ioredis";
import { processDocument } from "@pdfly/runner";
import { createStorageFromEnv } from "@pdfly/storage";

function loadEnv(): void {
  const candidates = [
    resolve(process.cwd(), ".env"),
    resolve(__dirname, "../../../.env"),
    resolve(__dirname, "../../../../.env"),
  ];
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    try {
      process.loadEnvFile(file);
      return;
    } catch {
      /* fichier ignoré */
    }
  }
}

function log(level: "info" | "warn" | "error", message: string, meta?: Record<string, unknown>): void {
  const line = JSON.stringify({ ts: new Date().toISOString(), service: "pdfly-worker", level, message, ...(meta ?? {}) });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

async function main(): Promise<void> {
  loadEnv();
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL requis pour le worker BullMQ.");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL requis pour le worker.");
  const queueName = process.env.QUEUE_NAME || "pdfly-jobs";
  const concurrency = Math.min(32, Math.max(1, Number(process.env.WORKER_CONCURRENCY || 2)));

  const prisma = new PrismaClient();
  const storage = createStorageFromEnv(process.env);
  const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null, enableReadyCheck: false });
  connection.on("error", (error) => log("warn", "redis.error", { error: error.message }));

  const worker = new Worker(
    queueName,
    async (job) => {
      const documentId = (job.data as { documentId?: unknown })?.documentId;
      if (typeof documentId !== "string" || !documentId) throw new Error("Job sans documentId valide.");
      log("info", "job.start", { jobId: job.id, documentId, attempt: job.attemptsMade + 1 });
      return processDocument({ prisma, storage, log }, documentId);
    },
    {
      connection,
      concurrency,
      lockDuration: 180_000,
    },
  );

  worker.on("completed", (job) => log("info", "job.completed", { jobId: job.id }));
  worker.on("failed", (job, error) => log("error", "job.failed", { jobId: job?.id, error: error.message }));
  worker.on("error", (error) => log("error", "worker.error", { error: error.message }));

  log("info", "worker.started", { queue: queueName, concurrency, storage: storage.constructor.name });

  let closing = false;
  const shutdown = async (signal: string) => {
    if (closing) return;
    closing = true;
    log("info", "worker.stopping", { signal });
    await worker.close().catch(() => undefined);
    connection.disconnect();
    await prisma.$disconnect().catch(() => undefined);
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

void main().catch((error) => {
  log("error", "worker.fatal", { error: error instanceof Error ? error.message : String(error) });
  process.exit(1);
});
