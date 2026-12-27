import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  Res,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { Prisma } from "@prisma/client";
import type { Response } from "express";
import {
  PLANS,
  ROLE,
  adminSetPlanSchema,
  adminSetRoleSchema,
  resolveEffectivePlan,
  startOfDay,
  startOfMonth,
  type PlanId,
} from "@pdfly/shared";
import { ActivityService } from "../activity/activity.module";
import { AdminOnly, type AuthUser, CurrentUser } from "../common/auth-user";
import { ZodValidationPipe } from "../common/zod.pipe";
import { EntitlementsService } from "../entitlements/entitlements.module";
import { PaymentsModule } from "../payments/payments.module";
import { PaymentsService } from "../payments/payments.service";
import { PrismaService } from "../prisma/prisma.service";

type ExportType = "users" | "payments" | "documents" | "subscriptions" | "activity" | "history";
const EXPORT_TYPES: ExportType[] = ["users", "payments", "documents", "subscriptions", "activity", "history"];

function toInt(value: string | undefined, fallback: number, max = 1000): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(Math.max(Math.trunc(n), 0), max) : fallback;
}

function monthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function dayKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csv(columns: string[], rows: unknown[][]): string {
  return "\uFEFF" + [columns.map(csvCell).join(";"), ...rows.map((r) => r.map(csvCell).join(";"))].join("\r\n");
}

const REVENUE_MONTHS = 6;
const DOC_DAYS = 14;

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementsService,
    private readonly payments: PaymentsService,
    private readonly activity: ActivityService,
  ) {}

  async getStats(now: Date = new Date()) {
    const monthStart = startOfMonth(now);
    const sixMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (REVENUE_MONTHS - 1), 1));
    const daysStart = startOfDay(new Date(now.getTime() - (DOC_DAYS - 1) * 86_400_000));

    const [
      usersCount,
      documentsCount,
      completedDocuments,
      paymentsSuccessCount,
      pendingPayments,
      revenueGroups,
      activeSubGroups,
      payments6m,
      subs6m,
      docs14d,
      recentPayments,
      recentUsers,
      recentDocs,
      recentSubs,
      latestActivity,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.pdfDocument.count(),
      this.prisma.pdfDocument.count({ where: { status: "completed" } }),
      this.prisma.payment.count({ where: { status: "success" } }),
      this.prisma.payment.count({ where: { status: "pending" } }),
      this.prisma.payment.groupBy({
        by: ["currency"],
        where: { status: "success" },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.subscription.groupBy({
        by: ["plan"],
        where: { status: "active", OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
        _count: { _all: true },
      }),
      this.prisma.payment.findMany({
        where: { status: "success", createdAt: { gte: sixMonthsAgo } },
        select: { amount: true, currency: true, createdAt: true, plan: true },
      }),
      this.prisma.subscription.findMany({
        where: { plan: { in: ["starter", "pro"] }, createdAt: { gte: sixMonthsAgo } },
        select: { plan: true, createdAt: true },
      }),
      this.prisma.pdfDocument.findMany({
        where: { createdAt: { gte: daysStart } },
        select: { status: true, createdAt: true },
      }),
      this.prisma.payment.findMany({
        orderBy: { createdAt: "desc" },
        take: 8,
        include: { user: { select: { email: true, fullName: true } } },
      }),
      this.prisma.user.findMany({
        orderBy: { createdAt: "desc" },
        take: 6,
        select: { id: true, email: true, fullName: true, role: true, createdAt: true },
      }),
      this.prisma.pdfDocument.findMany({
        orderBy: { createdAt: "desc" },
        take: 8,
        include: { user: { select: { email: true } } },
      }),
      this.prisma.subscription.findMany({
        orderBy: { createdAt: "desc" },
        take: 6,
        include: { user: { select: { email: true, fullName: true } } },
      }),
      this.prisma.activityLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
        include: { user: { select: { email: true } } },
      }),
    ]);

    const revenueByCurrency = revenueGroups.map((g) => ({
      currency: g.currency,
      amount: Number((g._sum.amount ?? 0).toString()).toFixed(2),
      count: g._count._all,
    }));

    const months: Array<{ key: string; label: string }> = [];
    for (let i = REVENUE_MONTHS - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      months.push({
        key: monthKey(d),
        label: d.toLocaleDateString("fr-FR", { month: "short", timeZone: "UTC" }).replace(".", ""),
      });
    }
    const revenueByMonth = months.map((m) => {
      const monthPayments = payments6m.filter((p) => monthKey(p.createdAt) === m.key);
      const xof = monthPayments
        .filter((p) => p.currency === "XOF")
        .reduce((sum, p) => sum + Number(p.amount.toString()), 0);
      return { month: m.key, label: m.label, xof: Math.round(xof), payments: monthPayments.length };
    });
    const subscriptionsByMonth = months.map((m) => {
      const monthSubs = subs6m.filter((s) => monthKey(s.createdAt) === m.key);
      return {
        month: m.key,
        label: m.label,
        starter: monthSubs.filter((s) => s.plan === "starter").length,
        pro: monthSubs.filter((s) => s.plan === "pro").length,
      };
    });
    const docsByDay: Array<{ date: string; label: string; completed: number; failed: number; other: number }> = [];
    for (let i = DOC_DAYS - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86_400_000);
      const key = dayKey(d);
      const dayDocs = docs14d.filter((doc) => dayKey(doc.createdAt) === key);
      docsByDay.push({
        date: key,
        label: d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "UTC" }),
        completed: dayDocs.filter((doc) => doc.status === "completed").length,
        failed: dayDocs.filter((doc) => doc.status === "failed").length,
        other: dayDocs.filter((doc) => doc.status === "pending" || doc.status === "processing").length,
      });
    }

    const active: Record<PlanId, number> = { free: 0, starter: 0, pro: 0 };
    for (const g of activeSubGroups) active[g.plan] = g._count._all;
    const paidActive = active.starter + active.pro;
    active.free = Math.max(0, usersCount - paidActive);
    const mrr = {
      currency: "XOF",
      starter: active.starter * PLANS.starter.price,
      pro: active.pro * PLANS.pro.price,
      total: active.starter * PLANS.starter.price + active.pro * PLANS.pro.price,
    };

    return {
      generatedAt: now.toISOString(),
      kpis: {
        users: usersCount,
        documents: documentsCount,
        completedDocuments,
        payments: paymentsSuccessCount,
        pendingPayments,
        revenueByCurrency,
      },
      activeSubscriptions: [
        { plan: "pro", label: "Pro", count: active.pro },
        { plan: "starter", label: "Starter", count: active.starter },
        { plan: "free", label: "Free", count: active.free },
      ],
      mrr,
      revenueByMonth,
      subscriptionsByMonth,
      docsByDay,
      recentPayments: recentPayments.map((p) => ({
        ...this.payments.serialize(p, true),
        userEmail: p.user.email,
        userName: p.user.fullName,
      })),
      recentUsers: recentUsers.map((u) => ({ ...u, createdAt: u.createdAt.toISOString() })),
      recentDocuments: recentDocs.map((d) => ({
        id: d.id,
        originalName: d.originalName,
        operation: d.operation,
        toolId: d.toolId,
        status: d.status,
        fileSize: d.fileSize,
        createdAt: d.createdAt.toISOString(),
        userEmail: d.user.email,
      })),
      recentSubscriptions: recentSubs.map((s) => ({
        id: s.id,
        plan: s.plan,
        status: s.status,
        expiresAt: s.expiresAt ? s.expiresAt.toISOString() : null,
        createdAt: s.createdAt.toISOString(),
        userEmail: s.user.email,
        userName: s.user.fullName,
      })),
      latestActivity: latestActivity.map((a) => ({
        id: a.id,
        action: a.action,
        toolId: a.toolId,
        details: a.details,
        createdAt: a.createdAt.toISOString(),
        userEmail: a.user?.email ?? null,
      })),
    };
  }

  async listUsers(q: string | undefined, limit: number, offset: number) {
    const search = q?.trim();
    const where: Prisma.UserWhereInput = search
      ? {
          OR: [
            { email: { contains: search.slice(0, 100), mode: "insensitive" } },
            { fullName: { contains: search.slice(0, 100), mode: "insensitive" } },
          ],
        }
      : {};
    const take = Math.min(Math.max(limit, 1), 100);
    const skip = Math.max(offset, 0);
    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take,
        skip,
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          emailVerified: true,
          createdAt: true,
          subscriptions: { orderBy: { createdAt: "desc" }, take: 2 },
          _count: { select: { documents: true, payments: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    const ids = users.map((u) => u.id);
    const monthStart = startOfMonth();
    const [docUsage, aiUsage] = await Promise.all([
      ids.length
        ? this.prisma.pdfDocument.groupBy({
            by: ["userId"],
            where: { userId: { in: ids }, status: "completed", createdAt: { gte: monthStart } },
            _count: { _all: true },
          })
        : [],
      ids.length
        ? this.prisma.aiUsage.groupBy({
            by: ["userId"],
            where: { userId: { in: ids }, createdAt: { gte: monthStart } },
            _count: { _all: true },
          })
        : [],
    ]);
    return {
      items: users.map((u) => {
        const latest = u.subscriptions[0];
        const effective = resolveEffectivePlan(
          latest ? { plan: latest.plan, status: latest.status, expiresAt: latest.expiresAt } : null,
        );
        return {
          id: u.id,
          email: u.email,
          fullName: u.fullName,
          role: u.role,
          emailVerified: u.emailVerified,
          createdAt: u.createdAt.toISOString(),
          plan: effective.plan,
          planExpiresAt: effective.expiresAt ? effective.expiresAt.toISOString() : null,
          documentsCount: u._count.documents,
          paymentsCount: u._count.payments,
          operationsThisMonth: docUsage.find((d) => d.userId === u.id)?._count._all ?? 0,
          aiCreditsUsed: aiUsage.find((a) => a.userId === u.id)?._count._all ?? 0,
          limits: PLANS[effective.plan].limits,
        };
      }),
      total,
      limit: take,
      offset: skip,
    };
  }

  async setUserPlan(adminId: string, userId: string, plan: PlanId, durationDays?: number) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new BadRequestException({ message: "Utilisateur introuvable.", code: "USER_NOT_FOUND" });
    const state = await this.entitlements.grantPlan(userId, plan, { durationDays, actorId: adminId, reason: "admin" });
    await this.prisma.notification.create({
      data: {
        userId,
        title: "Plan modifié par un administrateur",
        message:
          plan === "free"
            ? "Votre compte a été basculé sur le plan Free."
            : `Le plan ${PLANS[plan].name} vous a été accordé pour ${durationDays ?? 30} jours.`,
      },
    });
    return { userId, plan: state.plan, expiresAt: state.expiresAt ? state.expiresAt.toISOString() : null };
  }

  async setUserRole(adminId: string, userId: string, role: "user" | "admin") {
    if (adminId === userId && role !== ROLE.ADMIN) {
      throw new BadRequestException({ message: "Vous ne pouvez pas retirer votre propre rôle administrateur.", code: "SELF_DEMOTION" });
    }
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new BadRequestException({ message: "Utilisateur introuvable.", code: "USER_NOT_FOUND" });
    const updated = await this.prisma.user.update({ where: { id: userId }, data: { role }, select: { id: true, role: true } });
    await this.activity.log({ userId: adminId, action: "admin.role_changed", details: { targetUserId: userId, role } });
    return updated;
  }

  async listActivity(q: string | undefined, limit: number, offset: number) {
    const take = Math.min(Math.max(limit, 1), 100);
    const skip = Math.max(offset, 0);
    const include = { user: { select: { email: true, fullName: true } } } as const;
    const map = (a: {
      id: string;
      action: string;
      toolId: string | null;
      details: Prisma.JsonValue;
      createdAt: Date;
      ip: string | null;
      user: { email: string; fullName: string } | null;
    }) => ({
      id: a.id,
      action: a.action,
      toolId: a.toolId,
      details: a.details,
      createdAt: a.createdAt.toISOString(),
      ip: a.ip,
      userEmail: a.user?.email ?? null,
      userName: a.user?.fullName ?? null,
    });
    const search = q?.trim().toLowerCase();
    if (!search) {
      const [items, total] = await Promise.all([
        this.prisma.activityLog.findMany({ orderBy: { createdAt: "desc" }, take, skip, include }),
        this.prisma.activityLog.count(),
      ]);
      return { items: items.map(map), total, limit: take, offset: skip, searchLimited: false };
    }
    // Recherche texte sur les 500 activités les plus récentes (journal d'audit).
    const recent = await this.prisma.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: 500, include });
    const filtered = recent.filter((a) =>
      [a.action, a.toolId ?? "", a.user?.email ?? "", a.user?.fullName ?? "", JSON.stringify(a.details ?? {})]
        .join(" ")
        .toLowerCase()
        .includes(search),
    );
    return {
      items: filtered.slice(skip, skip + take).map(map),
      total: filtered.length,
      limit: take,
      offset: skip,
      searchLimited: true,
    };
  }

  async listPayments(q: string | undefined, status: string | undefined, limit: number, offset: number) {
    const take = Math.min(Math.max(limit, 1), 100);
    const skip = Math.max(offset, 0);
    const where: Prisma.PaymentWhereInput = {};
    if (status && ["pending", "success", "failed", "cancelled"].includes(status)) {
      where.status = status as Prisma.PaymentWhereInput["status"];
    }
    const search = q?.trim();
    if (search) {
      where.OR = [
        { providerPaymentId: { contains: search, mode: "insensitive" } },
        { customerEmail: { contains: search, mode: "insensitive" } },
        { user: { email: { contains: search, mode: "insensitive" } } },
      ];
    }
    const [items, total] = await Promise.all([
      this.prisma.payment.findMany({ where, orderBy: { createdAt: "desc" }, take, skip, include: { user: { select: { email: true, fullName: true } } } }),
      this.prisma.payment.count({ where }),
    ]);
    return {
      items: items.map((p) => ({
        ...this.payments.serialize(p, true),
        providerPaymentId: p.providerPaymentId,
        userEmail: p.user.email,
        userName: p.user.fullName,
        createdAt: p.createdAt.toISOString(),
      })),
      total,
      limit: take,
      offset: skip,
    };
  }

  async exportCsv(type: string, adminId: string): Promise<{ csv: string; filename: string }> {
    if (!EXPORT_TYPES.includes(type as ExportType)) {
      throw new BadRequestException({ message: "Type d'export inconnu.", code: "INVALID_EXPORT_TYPE" });
    }
    const date = new Date().toISOString().slice(0, 10);
    let content = "";
    const LIMIT = 50_000;

    switch (type as ExportType) {
      case "users": {
        const users = await this.prisma.user.findMany({
          orderBy: { createdAt: "asc" },
          take: LIMIT,
          include: { subscriptions: { orderBy: { createdAt: "desc" }, take: 1 } },
        });
        content = csv(
          ["id", "email", "nom", "role", "email_verifie", "plan_effectif", "inscription"],
          users.map((u) => {
            const plan = resolveEffectivePlan(
              u.subscriptions[0]
                ? { plan: u.subscriptions[0].plan, status: u.subscriptions[0].status, expiresAt: u.subscriptions[0].expiresAt }
                : null,
            ).plan;
            return [u.id, u.email, u.fullName, u.role, u.emailVerified, plan, u.createdAt.toISOString()];
          }),
        );
        break;
      }
      case "payments": {
        const payments = await this.prisma.payment.findMany({ orderBy: { createdAt: "desc" }, take: LIMIT, include: { user: { select: { email: true } } } });
        content = csv(
          ["id", "email", "plan", "montant", "devise", "statut", "reseau", "pays", "provider_payment_id", "cree_le", "paye_le"],
          payments.map((p) => [
            p.id,
            p.user.email,
            p.plan,
            Number(p.amount.toString()).toFixed(2),
            p.currency,
            p.status,
            p.network,
            p.country,
            p.providerPaymentId ?? "",
            p.createdAt.toISOString(),
            p.paidAt ? p.paidAt.toISOString() : "",
          ]),
        );
        break;
      }
      case "documents": {
        const docs = await this.prisma.pdfDocument.findMany({ orderBy: { createdAt: "desc" }, take: LIMIT, include: { user: { select: { email: true } } } });
        content = csv(
          ["id", "email", "nom_original", "outil", "operation", "statut", "taille", "pages_resultat", "langue", "format", "modele", "cree_le", "termine_le", "erreur"],
          docs.map((d) => [
            d.id,
            d.user.email,
            d.originalName,
            d.toolId,
            d.operation,
            d.status,
            d.fileSize,
            d.resultPages ?? "",
            d.docLanguage ?? "",
            d.pageFormat ?? "",
            d.layoutTemplate ?? "",
            d.createdAt.toISOString(),
            d.completedAt ? d.completedAt.toISOString() : "",
            d.errorMessage ?? "",
          ]),
        );
        break;
      }
      case "subscriptions": {
        const subs = await this.prisma.subscription.findMany({ orderBy: { createdAt: "desc" }, take: LIMIT, include: { user: { select: { email: true } } } });
        content = csv(
          ["id", "email", "plan", "statut", "debut", "expiration", "paiement_id", "cree_le"],
          subs.map((s) => [
            s.id,
            s.user.email,
            s.plan,
            s.status,
            s.startsAt.toISOString(),
            s.expiresAt ? s.expiresAt.toISOString() : "",
            s.paymentId ?? "",
            s.createdAt.toISOString(),
          ]),
        );
        break;
      }
      case "activity": {
        const logs = await this.prisma.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: LIMIT, include: { user: { select: { email: true } } } });
        content = csv(
          ["id", "email", "action", "outil", "details", "ip", "date"],
          logs.map((a) => [a.id, a.user?.email ?? "", a.action, a.toolId ?? "", JSON.stringify(a.details ?? {}), a.ip ?? "", a.createdAt.toISOString()]),
        );
        break;
      }
      case "history": {
        const [payments, docs] = await Promise.all([
          this.prisma.payment.findMany({ where: { status: "success" }, orderBy: { createdAt: "desc" }, take: LIMIT, include: { user: { select: { email: true } } } }),
          this.prisma.pdfDocument.findMany({ orderBy: { createdAt: "desc" }, take: LIMIT, include: { user: { select: { email: true } } } }),
        ]);
        const rows: Array<{ date: Date; cells: unknown[] }> = [
          ...payments.map((p) => ({
            date: p.createdAt,
            cells: ["paiement", p.createdAt.toISOString(), p.user.email, `${p.plan} · ${p.network}`, p.status, Number(p.amount.toString()).toFixed(2), p.currency],
          })),
          ...docs.map((d) => ({
            date: d.createdAt,
            cells: ["document", d.createdAt.toISOString(), d.user.email, `${d.operation} · ${d.originalName}`, d.status, "", ""],
          })),
        ];
        rows.sort((a, b) => b.date.getTime() - a.date.getTime());
        content = csv(["type", "date", "email", "detail", "statut", "montant", "devise"], rows.slice(0, LIMIT * 2).map((r) => r.cells));
        break;
      }
    }
    await this.activity.log({ userId: adminId, action: "admin.export", details: { type, rows: content.split("\r\n").length - 1 } });
    return { csv: content, filename: `pdfly-${type}-${date}.csv` };
  }
}

@ApiTags("admin")
@ApiBearerAuth()
@AdminOnly()
@Controller("admin")
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get("stats")
  stats() {
    return this.admin.getStats();
  }

  @Get("users")
  users(@Query("q") q?: string, @Query("limit") limit?: string, @Query("offset") offset?: string) {
    return this.admin.listUsers(q, toInt(limit, 20, 100), toInt(offset, 0, 1_000_000));
  }

  @Patch("users/:id/plan")
  setPlan(
    @CurrentUser() admin: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(adminSetPlanSchema)) body: { plan: PlanId; durationDays?: number },
  ) {
    return this.admin.setUserPlan(admin.id, id, body.plan, body.durationDays);
  }

  @Patch("users/:id/role")
  setRole(
    @CurrentUser() admin: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(adminSetRoleSchema)) body: { role: "user" | "admin" },
  ) {
    return this.admin.setUserRole(admin.id, id, body.role);
  }

  @Get("activity")
  activity(@Query("q") q?: string, @Query("limit") limit?: string, @Query("offset") offset?: string) {
    return this.admin.listActivity(q, toInt(limit, 30, 100), toInt(offset, 0, 1_000_000));
  }

  @Get("payments")
  payments(
    @Query("q") q?: string,
    @Query("status") status?: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
  ) {
    return this.admin.listPayments(q, status, toInt(limit, 20, 100), toInt(offset, 0, 1_000_000));
  }

  @Get("export/:type")
  async export(
    @CurrentUser() admin: AuthUser,
    @Param("type") type: string,
    @Res() res: Response,
  ): Promise<void> {
    const { csv: content, filename } = await this.admin.exportCsv(type, admin.id);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.status(200).send(content);
  }
}

@Module({
  imports: [PaymentsModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
