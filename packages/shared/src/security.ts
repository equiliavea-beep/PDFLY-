import { createHmac, timingSafeEqual } from "crypto";

/**
 * Signature webhook SasPay :
 *   signed = `${timestamp}.${rawBody}`
 *   signature = hex(HMAC_SHA256(signing_secret, signed))
 * Le corps brut doit être utilisé tel quel (jamais une re-sérialisation).
 */
export function computeWebhookSignature(secret: string, timestamp: string, rawBody: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
}

export interface WebhookVerificationInput {
  secret: string;
  rawBody: string;
  signature: string | undefined;
  timestamp: string | undefined;
  toleranceSeconds?: number;
  nowSeconds?: number;
}

export interface WebhookVerificationResult {
  valid: boolean;
  reason?: "missing_headers" | "not_configured" | "timestamp_invalid" | "timestamp_expired" | "signature_invalid";
}

export function verifyWebhookSignature(input: WebhookVerificationInput): WebhookVerificationResult {
  const { secret, rawBody, signature, timestamp } = input;
  const tolerance = input.toleranceSeconds ?? 300;
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (!secret) return { valid: false, reason: "not_configured" };
  if (!signature || !timestamp) return { valid: false, reason: "missing_headers" };
  if (!/^\d{1,12}$/.test(timestamp)) return { valid: false, reason: "timestamp_invalid" };
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(now - ts) > tolerance) {
    return { valid: false, reason: "timestamp_expired" };
  }
  const expected = computeWebhookSignature(secret, timestamp, rawBody);
  const provided = signature.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(provided)) return { valid: false, reason: "signature_invalid" };
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(provided, "hex");
  if (a.length !== b.length) return { valid: false, reason: "signature_invalid" };
  return timingSafeEqual(a, b) ? { valid: true } : { valid: false, reason: "signature_invalid" };
}
