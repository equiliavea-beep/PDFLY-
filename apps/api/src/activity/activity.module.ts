import { Global, Injectable, Logger, Module } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

export interface ActivityInput {
  userId?: string | null;
  action: string;
  details?: Prisma.InputJsonValue;
  toolId?: string | null;
  ip?: string | null;
}

@Injectable()
export class ActivityService {
  private readonly logger = new Logger(ActivityService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Journalise une action utilisateur/admin. N'échoue jamais l'action métier. */
  async log(input: ActivityInput): Promise<void> {
    try {
      await this.prisma.activityLog.create({
        data: {
          userId: input.userId ?? null,
          action: input.action,
          details: input.details,
          toolId: input.toolId ?? null,
          ip: input.ip ?? null,
        },
      });
    } catch (error) {
      this.logger.warn(`Activité non journalisée (${input.action}) : ${String(error)}`);
    }
  }

  async listForUser(userId: string, limit = 20) {
    return this.prisma.activityLog.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(limit, 1), 100),
    });
  }
}

@Global()
@Module({
  providers: [ActivityService],
  exports: [ActivityService],
})
export class ActivityModule {}
