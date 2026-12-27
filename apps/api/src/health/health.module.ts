import { Controller, Get, Module, Res } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { Public } from "../common/auth-user";
import { QueueService } from "../documents/queue.service";
import { PrismaService } from "../prisma/prisma.service";
import { StorageService } from "../storage/storage.service";

@ApiTags("health")
@Controller("health")
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    private readonly storage: StorageService,
  ) {}

  @Public()
  @Get()
  async check(@Res({ passthrough: true }) res: Response) {
    let database = false;
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      database = true;
    } catch {
      database = false;
    }
    const queueOk = await this.queue.ping();
    const healthy = database && queueOk;
    if (!healthy) res.status(503);
    return {
      status: healthy ? "ok" : "degraded",
      components: {
        database: database ? "up" : "down",
        queue: this.queue.mode === "inline" ? "inline" : queueOk ? "up" : "down",
        storage: this.storage.driverName.toLowerCase().includes("s3") ? "s3" : "local",
      },
      timestamp: new Date().toISOString(),
    };
  }
}

@Module({
  controllers: [HealthController],
})
export class HealthModule {}
