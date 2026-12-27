/**
 * Client HTTP SasPay — utilisé uniquement côté serveur.
 * Spécification : https://docs.saspay.me/api-reference/openapi.json (base https://api.saspay.me/api/v1)
 * Endpoints utilisés : POST /payments/softpay/ et GET /payments/{payment_id}/verify/.
 * Aucun endpoint, champ ou statut n'est inventé.
 */
export interface SoftpayCustomer {
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
}

export interface SoftpayRequest {
  amount: string;
  currency: string;
  country: string;
  description?: string;
  customer: SoftpayCustomer;
  network: string;
  metadata?: Record<string, unknown>;
  /** Requis par SasPay pour les réseaux globaux `card` (page hébergée). */
  return_url?: string;
}

export interface SoftpayResponse {
  id: string;
  status: string;
  checkout_url?: string;
  message?: string;
}

export interface VerifyResponse {
  id: string;
  status: string;
  reference?: string;
  requested_amount?: string;
  amount?: string;
  net_amount?: string;
  currency?: string;
  [key: string]: unknown;
}

export class SasPayError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly retryAfter?: string,
  ) {
    super(message);
    this.name = "SasPayError";
  }
}

export class SasPayClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;

  constructor(options: { apiKey: string; baseUrl: string; timeoutMs?: number }) {
    this.apiKey = options.apiKey;
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.timeoutMs = options.timeoutMs ?? 25_000;
  }

  get configured(): boolean {
    return Boolean(this.apiKey);
  }

  private async request<T>(method: "GET" | "POST", path: string, options: { body?: unknown; idempotencyKey?: string } = {}): Promise<T> {
    if (!this.apiKey) {
      throw new SasPayError(0, "not_configured", "SasPay n'est pas configuré côté serveur.");
    }
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      Accept: "application/json",
    };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw new SasPayError(0, "network_error", "SasPay n'a pas répondu dans le délai imparti.");
    }

    const text = await response.text().catch(() => "");
    let data: Record<string, unknown> = {};
    if (text) {
      try {
        data = JSON.parse(text) as Record<string, unknown>;
      } catch {
        data = {};
      }
    }

    if (!response.ok) {
      const providerCode = typeof data.code === "string" ? data.code : `http_${response.status}`;
      const providerMessage = typeof data.message === "string" ? data.message : "";
      throw new SasPayError(
        response.status,
        providerCode,
        this.mapErrorMessage(response.status, providerMessage),
        response.headers.get("retry-after") ?? undefined,
      );
    }
    return data as T;
  }

  /** Messages lisibles par statut, sans jamais exposer la clé ou des détails internes. */
  private mapErrorMessage(status: number, providerMessage: string): string {
    switch (status) {
      case 401:
        return "Authentification SasPay refusée (clé API invalide ou expirée).";
      case 403:
        return "Opération SasPay non autorisée (scope de clé ou IP non autorisée).";
      case 404:
        return "Paiement introuvable chez SasPay.";
      case 409:
        return "Conflit SasPay : la requête a déjà été traitée ou entre en conflit.";
      case 422:
        return `Paiement refusé par SasPay : ${providerMessage || "paramètres invalides"}`;
      case 429:
        return "Trop de requêtes vers SasPay. Réessayez dans quelques instants.";
      default:
        return status >= 500
          ? "SasPay est momentanément indisponible."
          : `Erreur SasPay (${status}).`;
    }
  }

  /** POST /payments/softpay/ — initie un paiement Mobile Money ou carte. */
  async softpay(payload: SoftpayRequest, idempotencyKey: string): Promise<SoftpayResponse> {
    const data = await this.request<Record<string, unknown>>("POST", "/payments/softpay/", {
      body: payload,
      idempotencyKey,
    });
    if (typeof data.id !== "string" || !data.id) {
      throw new SasPayError(502, "invalid_response", "Réponse SasPay inattendue (identifiant de paiement manquant).");
    }
    return {
      id: data.id,
      status: typeof data.status === "string" ? data.status : "PENDING",
      checkout_url: typeof data.checkout_url === "string" ? data.checkout_url : "",
      message: typeof data.message === "string" ? data.message : undefined,
    };
  }

  /** GET /payments/{payment_id}/verify/ — seule source de vérité pour activer un abonnement. */
  async verify(paymentId: string): Promise<VerifyResponse> {
    const data = await this.request<Record<string, unknown>>("GET", `/payments/${encodeURIComponent(paymentId)}/verify/`);
    if (typeof data.id !== "string" || typeof data.status !== "string") {
      throw new SasPayError(502, "invalid_response", "Réponse SasPay inattendue lors de la vérification.");
    }
    return data as VerifyResponse;
  }
}
