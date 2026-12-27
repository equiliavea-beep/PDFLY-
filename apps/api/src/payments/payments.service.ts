import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Payment } from "@prisma/client";
import { randomUUID } from "crypto";
import {
  CARD_NETWORK,
  PLANS,
  SASPAY_COUNTRIES,
  SUBSCRIPTION_DAYS,
  addDays,
  amountToDecimalString,
  isNetworkAllowed,
  verifyWebhookSignature,
  type CheckoutInput,
} from "@pdfly/shared";
import { ActivityService } from "../activity/activity.module";
import type { AuthUser } from "../common/auth-user";
import { sha256Hex } from "../common/crypto";
import { EntitlementsService } from "../entitlements/entitlements.module";
import { PrismaService } from "../prisma/prisma.service";
import { SasPayClient, SasPayError, type VerifyResponse } from "./saspay.client";

export interface SerializedPayment {
  id: string;
  plan: string;
  amount: string;
  currency: string;
  status: string;
  network: string;
  country: string;
  provider: string;
  checkoutUrl: string | null;
  failureReason: string | null;
  createdAt: string;
  paidAt: string | null;
  customerEmail?: string | null;
  customerName?: string | null;
}

const REVERIFY_INTERVAL_MS = 120_000;

@Injectable()
export class PaymentsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly client: SasPayClient;
  private readonly lastVerifyAttempt = new Map<string, number>();
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly entitlements: EntitlementsService,
    private readonly activity: ActivityService,
  ) {
    this.client = new SasPayClient({
      apiKey: config.get<string>("SASPAY_API_KEY") ?? "",
      baseUrl: config.get<string>("SASPAY_BASE_URL") ?? "https://api.saspay.me/api/v1",
    });
  }

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.reverifyPending().catch((error) => this.logger.warn(`Revérification périodique : ${String(error)}`));
    }, REVERIFY_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  catalog() {
    return { countries: SASPAY_COUNTRIES, cardNetwork: CARD_NETWORK };
  }

  serialize(payment: Payment, admin = false): SerializedPayment {
    const base: SerializedPayment = {
      id: payment.id,
      plan: payment.plan,
      amount: Number(payment.amount.toString()).toFixed(2),
      currency: payment.currency,
      status: payment.status,
      network: payment.network,
      country: payment.country,
      provider: payment.provider,
      checkoutUrl: payment.status === "pending" ? payment.checkoutUrl : null,
      failureReason: payment.failureReason,
      createdAt: payment.createdAt.toISOString(),
      paidAt: payment.paidAt ? payment.paidAt.toISOString() : null,
    };
    if (admin) {
      base.customerEmail = payment.customerEmail;
      base.customerName = payment.customerName;
    }
    return base;
  }

  private toHttpError(error: SasPayError): HttpException {
    this.logger.warn(`SasPay error status=${error.status} code=${error.code}`);
    if (error.status === 422) {
      return new BadRequestException({ message: error.message, code: "SASPAY_PAYMENT_REJECTED" });
    }
    if (error.status === 409) {
      return new ConflictException({ message: error.message, code: "SASPAY_CONFLICT" });
    }
    if (error.status === 429) {
      return new HttpException({ message: error.message, code: "SASPAY_RATE_LIMITED" }, 429);
    }
    return new ServiceUnavailableException({
      message:
        error.status === 0
          ? "SasPay n'a pas répondu. Vérifiez « Mes paiements » avant de réessayer."
          : "Le paiement est momentanément indisponible. Réessayez plus tard.",
      code: error.status === 0 ? "SASPAY_UNREACHABLE" : "SASPAY_UNAVAILABLE",
    });
  }

  /**
   * Initie un paiement SasPay :
   * 1) crée un Payment local PENDING, 2) POST /payments/softpay/ avec Idempotency-Key,
   * 3) retourne checkout_url (redirection) ou l'identifiant à faire vérifier.
   * Aucun accès n'est activé à ce stade : seule la vérification SUCCESS active le plan.
   */
  async createCheckout(user: AuthUser, input: CheckoutInput) {
    const plan = PLANS[input.planId];
    if (!plan || plan.price <= 0) {
      throw new BadRequestException({ message: "Plan payant requis.", code: "INVALID_PLAN" });
    }
    if (!this.client.configured) {
      throw new ServiceUnavailableException({
        message: "Les paiements SasPay ne sont pas configurés sur cette instance.",
        code: "PAYMENTS_NOT_CONFIGURED",
      });
    }
    const country = input.country.toUpperCase();
    const network = input.network;
    if (!isNetworkAllowed(country, network)) {
      throw new BadRequestException({ message: "Réseau de paiement indisponible pour ce pays.", code: "INVALID_NETWORK" });
    }

    const paymentId = randomUUID();
    const idempotencyKey = randomUUID();
    const parts = user.fullName.trim().split(/\s+/).filter(Boolean);
    const firstName = parts[0] ?? "Client";
    const lastName = parts.slice(1).join(" ") || firstName;
    const frontendUrl = (this.config.get<string>("FRONTEND_URL") ?? "http://localhost:5173").replace(/\/+$/, "");
    const returnUrl = `${frontendUrl}/payment/success?payment_id=${paymentId}`;
    const amount = amountToDecimalString(plan.price);

    const payment = await this.prisma.payment.create({
      data: {
        id: paymentId,
        userId: user.id,
        provider: "saspay",
        plan: plan.id,
        amount,
        currency: "XOF",
        status: "pending",
        network,
        country,
        phone: input.phone.trim(),
        customerName: user.fullName,
        customerEmail: user.email,
        idempotencyKey,
      },
    });

    const payload = {
      amount,
      currency: "XOF",
      country,
      description: `Abonnement PDFly Flow ${plan.name} (${SUBSCRIPTION_DAYS} jours)`,
      customer: { email: user.email, first_name: firstName.slice(0, 60), last_name: lastName.slice(0, 60), phone: input.phone.trim() },
      network,
      metadata: { planId: plan.id, userId: user.id, paymentId },
      // SasPay exige return_url pour le réseau global `card` (page hébergée uniquement).
      ...(network === CARD_NETWORK.code ? { return_url: returnUrl } : {}),
    };

    let response;
    try {
      response = await this.client.softpay(payload, idempotencyKey);
    } catch (error) {
      if (error instanceof SasPayError) {
        if (error.status >= 400 && error.status < 500) {
          await this.prisma.payment.update({
            where: { id: payment.id },
            data: { status: "failed", failureReason: error.message.slice(0, 300) },
          });
          await this.activity.log({
            userId: user.id,
            action: "payment.failed",
            details: { paymentId: payment.id, reason: error.code, status: error.status },
          });
        } else {
          this.logger.warn(`SasPay softpay indéterminé pour ${payment.id} : status=${error.status} code=${error.code}`);
        }
        throw this.toHttpError(error);
      }
      throw error;
    }

    const updated = await this.prisma.payment.update({
      where: { id: payment.id },
      data: {
        providerPaymentId: response.id,
        saleId: response.id,
        checkoutUrl: response.checkout_url ? response.checkout_url : null,
        metadata: { providerStatus: response.status },
      },
    });
    await this.activity.log({
      userId: user.id,
      action: "payment.initiated",
      details: { paymentId: payment.id, plan: plan.id, network, providerPaymentId: response.id },
    });
    const checkoutUrl = response.checkout_url?.trim() || null;
    return {
      paymentId: updated.id,
      status: updated.status,
      amount,
      currency: "XOF",
      network,
      checkoutUrl,
      requiresConfirmation: !checkoutUrl,
    };
  }

  /** Vérifie un paiement auprès de SasPay et synchronise l'état local. Seul SUCCESS active le plan. */
  async verifyAndSync(payment: Payment): Promise<Payment> {
    if (payment.status !== "pending" || !payment.providerPaymentId) return payment;
    let verify: VerifyResponse;
    try {
      verify = await this.client.verify(payment.providerPaymentId);
    } catch (error) {
      if (error instanceof SasPayError && error.status === 404) {
        this.logger.warn(`Paiement ${payment.id} introuvable chez SasPay (${payment.providerPaymentId}).`);
        return payment;
      }
      throw error;
    }
    const providerStatus = String(verify.status ?? "").toUpperCase();

    if (providerStatus === "SUCCESS") {
      // Contrôle d'intégrité du montant pour le Mobile Money (la carte peut être convertie en USD par SasPay).
      const requested = verify.requested_amount ?? verify.amount;
      if (payment.network !== CARD_NETWORK.code && requested !== undefined) {
        const expected = Number(payment.amount.toString());
        const received = Number(requested);
        if (!Number.isFinite(received) || Math.abs(received - expected) > 0.009) {
          await this.prisma.payment.update({
            where: { id: payment.id },
            data: { failureReason: `Montant vérifié différent du montant attendu (${requested} ≠ ${expected}).` },
          });
          await this.activity.log({
            userId: payment.userId,
            action: "payment.amount_mismatch",
            details: { paymentId: payment.id, providerPaymentId: payment.providerPaymentId, requested, expected },
          });
          this.logger.error(`Montant incohérent pour ${payment.id} : ${requested} ≠ ${expected}`);
          return (await this.prisma.payment.findUnique({ where: { id: payment.id } })) ?? payment;
        }
      }
      return this.fulfill(payment, verify);
    }

    if (providerStatus === "FAILED" || providerStatus === "CANCELLED") {
      const updated = await this.prisma.payment.updateMany({
        where: { id: payment.id, status: "pending" },
        data: {
          status: providerStatus === "FAILED" ? "failed" : "cancelled",
          verifiedAt: new Date(),
          failureReason: providerStatus === "FAILED" ? "Paiement refusé ou échoué chez SasPay." : "Paiement annulé.",
        },
      });
      if (updated.count > 0) {
        await this.activity.log({
          userId: payment.userId,
          action: providerStatus === "FAILED" ? "payment.failed" : "payment.cancelled",
          details: { paymentId: payment.id, providerPaymentId: payment.providerPaymentId },
        });
      }
      return (await this.prisma.payment.findUnique({ where: { id: payment.id } })) ?? payment;
    }
    // PENDING ou statut inconnu : aucun changement, aucune activation.
    return payment;
  }

  /** Active l'abonnement de façon atomique et idempotente (une seule activation par paiement). */
  private async fulfill(payment: Payment, verify: VerifyResponse): Promise<Payment> {
    let activated = false;
    let activatedPayment: Payment | null = null;
    const result = await this.prisma.$transaction(async (tx) => {
      const current = await tx.payment.findUnique({ where: { id: payment.id } });
      if (!current) throw new Error("Paiement introuvable");
      if (current.status !== "pending") return current;
      const now = new Date();
      // Transition conditionnelle pending -> success : sous concurrence (webhook + polling simultanés),
      // une seule transaction peut réclamer le paiement, les autres ne créent aucun abonnement.
      const claimed = await tx.payment.updateMany({
        where: { id: current.id, status: "pending" },
        data: {
          status: "success",
          paidAt: now,
          verifiedAt: now,
          failureReason: null,
          metadata: { providerStatus: "SUCCESS", providerReference: verify.reference ?? null },
        },
      });
      if (claimed.count === 0) return tx.payment.findUniqueOrThrow({ where: { id: current.id } });
      await tx.subscription.updateMany({ where: { userId: current.userId, status: "active" }, data: { status: "expired" } });
      await tx.subscription.create({
        data: {
          userId: current.userId,
          plan: current.plan,
          status: "active",
          startsAt: now,
          expiresAt: addDays(now, SUBSCRIPTION_DAYS),
          paymentId: current.id,
        },
      });
      await tx.notification.create({
        data: {
          userId: current.userId,
          title: "Paiement confirmé",
          message: `Votre plan ${PLANS[current.plan].name} est actif pour ${SUBSCRIPTION_DAYS} jours.`,
        },
      });
      activated = true;
      activatedPayment = current;
      return tx.payment.findUniqueOrThrow({ where: { id: current.id } });
    });
    if (activated && activatedPayment) {
      const paid = activatedPayment as Payment;
      await this.activity.log({
        userId: paid.userId,
        action: "payment.success",
        details: { paymentId: paid.id, plan: paid.plan, amount: Number(paid.amount.toString()).toFixed(2), currency: paid.currency },
      });
    }
    return result;
  }

  async getStatus(user: AuthUser, paymentId: string) {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment || (payment.userId !== user.id && user.role !== "admin")) {
      throw new NotFoundException({ message: "Paiement introuvable.", code: "PAYMENT_NOT_FOUND" });
    }
    let current = payment;
    if (payment.status === "pending" && payment.providerPaymentId) {
      const now = Date.now();
      const last = this.lastVerifyAttempt.get(payment.id) ?? 0;
      if (now - last >= 1500) {
        this.lastVerifyAttempt.set(payment.id, now);
        try {
          current = await this.verifyAndSync(payment);
        } catch (error) {
          this.logger.warn(`Vérification paiement ${payment.id} impossible : ${String(error)}`);
        }
      }
    } else if (payment.status !== "pending") {
      current = payment;
    } else {
      current = (await this.prisma.payment.findUnique({ where: { id: payment.id } })) ?? payment;
    }
    const planState = await this.entitlements.getPlanState(payment.userId);
    return {
      payment: this.serialize(current),
      subscription: {
        plan: planState.plan,
        expiresAt: planState.expiresAt ? planState.expiresAt.toISOString() : null,
        active: planState.plan !== "free",
      },
    };
  }

  async listMine(userId: string): Promise<SerializedPayment[]> {
    const payments = await this.prisma.payment.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    return payments.map((p) => this.serialize(p));
  }

  /** Revérifie les paiements en attente récents (max 10, moins de 24 h), comme le faisait la référence. */
  async reverifyPending(): Promise<number> {
    if (!this.client.configured) return 0;
    const payments = await this.prisma.payment.findMany({
      where: {
        provider: "saspay",
        status: "pending",
        providerPaymentId: { not: null },
        createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    });
    let changed = 0;
    for (const payment of payments) {
      const before = payment.status;
      try {
        const after = await this.verifyAndSync(payment);
        if (after.status !== before) changed++;
        await new Promise((resolve) => setTimeout(resolve, 350));
      } catch (error) {
        this.logger.warn(`Revérification ${payment.id} : ${String(error)}`);
      }
    }
    return changed;
  }

  /**
   * Webhook SasPay :
   * - signature HMAC-SHA256 sur `${timestamp}.${rawBody}` avec SASPAY_WEBHOOK_SECRET ;
   * - rejet si horodatage > 300 s ;
   * - idempotence par empreinte SHA-256 du corps brut ;
   * - l'activation repose toujours sur GET /payments/{id}/verify/ (jamais uniquement sur le webhook).
   */
  async handleWebhook(headers: Record<string, string | string[] | undefined>, rawBody: string): Promise<{ received: true; duplicate?: boolean }> {
    const secret = this.config.get<string>("SASPAY_WEBHOOK_SECRET") ?? "";
    if (!secret) {
      this.logger.error("Webhook SasPay reçu mais SASPAY_WEBHOOK_SECRET n'est pas configuré.");
      throw new ServiceUnavailableException({ message: "Webhooks non configurés.", code: "WEBHOOK_NOT_CONFIGURED" });
    }
    const signature = Array.isArray(headers["x-webhook-signature"]) ? headers["x-webhook-signature"][0] : headers["x-webhook-signature"];
    const timestamp = Array.isArray(headers["x-webhook-timestamp"]) ? headers["x-webhook-timestamp"][0] : headers["x-webhook-timestamp"];
    const verification = verifyWebhookSignature({
      secret,
      rawBody,
      signature,
      timestamp,
      toleranceSeconds: Number(this.config.get("SASPAY_WEBHOOK_TOLERANCE_SECONDS") ?? 300),
    });
    if (!verification.valid) {
      this.logger.warn(`Webhook SasPay rejeté : ${verification.reason}`);
      throw new UnauthorizedException({ message: "Signature de webhook invalide.", code: "INVALID_WEBHOOK_SIGNATURE" });
    }

    let body: { event?: unknown; data?: { id?: unknown; status?: unknown } };
    try {
      body = JSON.parse(rawBody) as typeof body;
    } catch {
      throw new BadRequestException({ message: "Corps de webhook JSON invalide.", code: "INVALID_WEBHOOK_BODY" });
    }
    const eventType = typeof body.event === "string" ? body.event : "";
    if (!eventType) throw new BadRequestException({ message: "Type d'événement manquant.", code: "INVALID_WEBHOOK_BODY" });

    const bodyHash = sha256Hex(rawBody);
    const existing = await this.prisma.webhookEvent.findUnique({ where: { bodyHash } });
    if (existing && (existing.status === "processed" || existing.status === "ignored")) {
      return { received: true, duplicate: true };
    }
    const webhookEvent = existing
      ? await this.prisma.webhookEvent.update({ where: { id: existing.id }, data: { status: "received", error: null } })
      : await this.prisma.webhookEvent.create({ data: { provider: "saspay", bodyHash, eventType, status: "received" } });

    const finish = (status: "processed" | "ignored") =>
      this.prisma.webhookEvent.update({ where: { id: webhookEvent.id }, data: { status, processedAt: new Date() } });

    try {
      if (eventType !== "transaction.success" && eventType !== "transaction.failed" && eventType !== "transaction.cancelled") {
        // webhook.test et événements non liés à un paiement : acquittés sans effet métier.
        await finish("ignored");
        return { received: true };
      }
      const providerPaymentId = typeof body.data?.id === "string" ? body.data.id : "";
      if (!providerPaymentId) {
        await finish("ignored");
        return { received: true };
      }
      const payment = await this.prisma.payment.findUnique({ where: { providerPaymentId } });
      if (!payment) {
        this.logger.warn(`Webhook ${eventType} pour un paiement inconnu : ${providerPaymentId}`);
        await finish("ignored");
        return { received: true };
      }
      // Toujours vérifier auprès de SasPay avant de modifier l'état local.
      await this.verifyAndSync(payment);
      await finish("processed");
      return { received: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.prisma.webhookEvent
        .update({ where: { id: webhookEvent.id }, data: { status: "error", error: message.slice(0, 300) } })
        .catch(() => undefined);
      this.logger.warn(`Webhook ${eventType} non traité (sera réessayé) : ${message}`);
      throw new ServiceUnavailableException({ message: "Traitement temporairement indisponible.", code: "WEBHOOK_RETRY" });
    }
  }
}
