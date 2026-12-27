import { BadRequestException, Controller, ForbiddenException, Get, Global, Injectable, Module } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  AI_FEATURES,
  PLANS,
  addDays,
  buildEntitlementSummary,
  checkAiCredits,
  checkFileSize,
  checkMonthlyOperations,
  checkToolPlan,
  isPlanId,
  resolveEffectivePlan,
  startOfMonth,
  type AiFeatureDefinition,
  type EntitlementSummary,
  type PlanId,
  type ToolDefinition,
} from "@pdfly/shared";
import { ActivityService } from "../activity/activity.module";
import { AuthUser, CurrentUser } from "../common/auth-user";
import { PrismaService } from "../prisma/prisma.service";

export interface PlanState {
  plan: PlanId;
  expiresAt: Date | null;
  subscriptionId: string | null;
}

@Injectable()
export class EntitlementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
  ) {}

  /** Plan effectif = dernier abonnement actif non expiré, sinon free. */
  async getPlanState(userId: string, now: Date = new Date()): Promise<PlanState> {
    const latest = await this.prisma.subscription.findFirst({
      where: { userId, status: "active" },
      orderBy: { createdAt: "desc" },
    });
    const effective = resolveEffectivePlan(
      latest ? { plan: latest.plan, status: latest.status, expiresAt: latest.expiresAt } : null,
      now,
    );
    if (latest && latest.status === "active" && effective.plan === "free" && latest.plan !== "free") {
      // Abonnement payant expiré : on le marque pour garder un historique cohérent.
      await this.prisma.subscription.updateMany({ where: { id: latest.id, status: "active" }, data: { status: "expired" } });
    }
    return {
      plan: effective.plan,
      expiresAt: effective.expiresAt,
      subscriptionId: effective.plan === "free" ? null : (latest?.id ?? null),
    };
  }

  async getUsage(userId: string, now: Date = new Date()): Promise<{ operationsThisMonth: number; aiCreditsUsedThisMonth: number }> {
    const monthStart = startOfMonth(now);
    const [operationsThisMonth, aiCreditsUsedThisMonth] = await Promise.all([
      this.prisma.pdfDocument.count({ where: { userId, status: "completed", createdAt: { gte: monthStart } } }),
      this.prisma.aiUsage.count({ where: { userId, createdAt: { gte: monthStart } } }),
    ]);
    return { operationsThisMonth, aiCreditsUsedThisMonth };
  }

  async getSummary(userId: string, now: Date = new Date()): Promise<EntitlementSummary> {
    const state = await this.getPlanState(userId, now);
    const usage = await this.getUsage(userId, now);
    return buildEntitlementSummary(state.plan, state.expiresAt, usage);
  }

  async assertToolAccess(userId: string, tool: ToolDefinition): Promise<PlanState> {
    if (!tool.implemented) {
      throw new BadRequestException({ message: "Cet outil n'est pas encore disponible.", code: "TOOL_NOT_IMPLEMENTED" });
    }
    const state = await this.getPlanState(userId);
    const decision = checkToolPlan(tool.plan, tool.name, state.plan);
    if (!decision.allowed) {
      throw new ForbiddenException({ message: decision.message, code: decision.code, requiredPlan: tool.plan, currentPlan: state.plan });
    }
    return state;
  }

  async assertUpload(userId: string, tool: ToolDefinition, sizeBytes: number, contentType: string, filename: string): Promise<PlanState> {
    const state = await this.assertToolAccess(userId, tool);
    const limits = PLANS[state.plan].limits;
    const sizeCheck = checkFileSize(sizeBytes, limits);
    if (!sizeCheck.allowed) throw new ForbiddenException({ message: sizeCheck.message, code: sizeCheck.code });
    const isSignature = tool.id === "sign" && contentType === "image/png";
    if (!tool.accept.includes(contentType) && !isSignature) {
      throw new BadRequestException({ message: "Type de fichier non accepté pour cet outil.", code: "INVALID_FILE_TYPE" });
    }
    const lower = filename.toLowerCase();
    const extOk = contentType === "application/pdf" ? lower.endsWith(".pdf") : /\.(jpe?g|png)$/.test(lower);
    if (!extOk) {
      throw new BadRequestException({ message: "L'extension du fichier ne correspond pas à son type.", code: "INVALID_FILE_TYPE" });
    }
    return state;
  }

  /** Vérifie les quotas avant de créer un traitement (les limites de pages sont contrôlées par DocumentsService). */
  async assertJob(userId: string, tool: ToolDefinition, inputSizes: number[]): Promise<PlanState> {
    const state = await this.assertToolAccess(userId, tool);
    const limits = PLANS[state.plan].limits;
    const maxBytes = limits.maxFileSizeMB * 1024 * 1024;
    for (const size of inputSizes) {
      const check = checkFileSize(size, limits);
      if (!check.allowed) throw new ForbiddenException({ message: check.message, code: check.code });
    }
    const total = inputSizes.reduce((sum, n) => sum + n, 0);
    // Plafond de sécurité du stockage : 10 × la taille d'un fichier, sans dépasser la limite entière PostgreSQL.
    if (total > maxBytes * 10 || total > 2_000_000_000) {
      throw new ForbiddenException({
        message: "Le volume total des fichiers dépasse la limite autorisée pour un traitement.",
        code: "FILE_TOO_LARGE",
      });
    }
    const { operationsThisMonth } = await this.getUsage(userId);
    const quota = checkMonthlyOperations(operationsThisMonth, limits);
    if (!quota.allowed) throw new ForbiddenException({ message: quota.message, code: quota.code });
    return state;
  }

  async assertAi(userId: string, feature: AiFeatureDefinition): Promise<PlanState> {
    const state = await this.getPlanState(userId);
    const planCheck = checkToolPlan(feature.minPlan, feature.label, state.plan);
    if (!planCheck.allowed) {
      throw new ForbiddenException({ message: planCheck.message, code: planCheck.code, requiredPlan: feature.minPlan, currentPlan: state.plan });
    }
    const { aiCreditsUsedThisMonth } = await this.getUsage(userId);
    const creditsCheck = checkAiCredits(aiCreditsUsedThisMonth, feature.credits, PLANS[state.plan].limits);
    if (!creditsCheck.allowed) throw new ForbiddenException({ message: creditsCheck.message, code: creditsCheck.code });
    return state;
  }

  /**
   * Active un plan (paiement confirmé ou décision admin).
   * L'abonnement actif précédent est expiré et un nouveau démarre maintenant.
   */
  async grantPlan(
    userId: string,
    plan: PlanId,
    options: { durationDays?: number; paymentId?: string | null; actorId?: string | null; reason?: string } = {},
  ): Promise<PlanState> {
    if (!isPlanId(plan)) throw new BadRequestException({ message: "Plan inconnu.", code: "INVALID_PLAN" });
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, fullName: true } });
    if (!user) throw new BadRequestException({ message: "Utilisateur introuvable.", code: "USER_NOT_FOUND" });
    const now = new Date();
    const days = options.durationDays ?? 30;
    const expiresAt = plan === "free" ? null : addDays(now, days);
    const created = await this.prisma.$transaction(async (tx) => {
      await tx.subscription.updateMany({ where: { userId, status: "active" }, data: { status: "expired" } });
      const sub = await tx.subscription.create({
        data: { userId, plan, status: "active", startsAt: now, expiresAt, paymentId: options.paymentId ?? null },
      });
      await tx.notification.create({
        data: {
          userId,
          title: "Abonnement mis à jour",
          message:
            plan === "free"
              ? "Votre compte est maintenant sur le plan Free."
              : `Votre plan ${PLANS[plan].name} est actif jusqu'au ${expiresAt!.toLocaleDateString("fr-FR")}.`,
        },
      });
      return sub;
    });
    await this.activity.log({
      userId: options.actorId ?? userId,
      action: options.actorId ? "admin.plan_changed" : "subscription.activated",
      details: { targetUserId: userId, plan, expiresAt: expiresAt?.toISOString() ?? null, paymentId: options.paymentId ?? null, reason: options.reason ?? null },
    });
    return { plan, expiresAt, subscriptionId: created.id };
  }
}

@ApiTags("entitlements")
@ApiBearerAuth()
@Controller("entitlements")
export class EntitlementsController {
  constructor(private readonly entitlements: EntitlementsService) {}

  @Get()
  getMine(@CurrentUser() user: AuthUser) {
    return this.entitlements.getSummary(user.id);
  }
}

const AI_FEATURES_PUBLIC = AI_FEATURES;

@Global()
@Module({
  providers: [EntitlementsService],
  controllers: [EntitlementsController],
  exports: [EntitlementsService],
})
export class EntitlementsModule {}

export { AI_FEATURES_PUBLIC };
