import { createHmac } from "crypto";
import { describe, expect, it } from "vitest";
import { computeWebhookSignature, verifyWebhookSignature } from "@pdfly/shared";

const SECRET = "whsec_test_secret_value";
const RAW_BODY = JSON.stringify({ event: "transaction.success", data: { id: "pay_123", status: "SUCCESS", amount: 1304 } });

function sign(secret: string, timestamp: string, body: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

describe("signature webhook SasPay", () => {
  const now = 1_800_000_000;
  const ts = String(now);

  it("calcule hex(HMAC_SHA256(secret, `${timestamp}.${rawBody}`))", () => {
    const expected = createHmac("sha256", SECRET).update(`${ts}.${RAW_BODY}`).digest("hex");
    expect(computeWebhookSignature(SECRET, ts, RAW_BODY)).toBe(expected);
    expect(computeWebhookSignature(SECRET, ts, RAW_BODY)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("accepte une signature valide et fraîche", () => {
    const signature = computeWebhookSignature(SECRET, ts, RAW_BODY);
    expect(verifyWebhookSignature({ secret: SECRET, rawBody: RAW_BODY, signature, timestamp: ts, nowSeconds: now })).toEqual({ valid: true });
  });

  it("accepte une signature en majuscules et un léger décalage dans la tolérance", () => {
    const signature = computeWebhookSignature(SECRET, ts, RAW_BODY).toUpperCase();
    expect(verifyWebhookSignature({ secret: SECRET, rawBody: RAW_BODY, signature, timestamp: ts, nowSeconds: now + 299 }).valid).toBe(true);
    expect(verifyWebhookSignature({ secret: SECRET, rawBody: RAW_BODY, signature, timestamp: ts, nowSeconds: now - 300 }).valid).toBe(true);
  });

  it("rejette une signature altérée ou calculée sur un autre corps", () => {
    const signature = computeWebhookSignature(SECRET, ts, RAW_BODY);
    const tampered = `${signature.slice(0, 63)}${signature.endsWith("0") ? "1" : "0"}`;
    expect(verifyWebhookSignature({ secret: SECRET, rawBody: RAW_BODY, signature: tampered, timestamp: ts, nowSeconds: now })).toEqual({
      valid: false,
      reason: "signature_invalid",
    });
    const otherBody = RAW_BODY.replace("1304", "1");
    expect(verifyWebhookSignature({ secret: SECRET, rawBody: otherBody, signature, timestamp: ts, nowSeconds: now })).toEqual({
      valid: false,
      reason: "signature_invalid",
    });
    expect(verifyWebhookSignature({ secret: "other-secret", rawBody: RAW_BODY, signature, timestamp: ts, nowSeconds: now }).valid).toBe(false);
  });

  it("rejette les signatures non hexadécimales ou de mauvaise longueur", () => {
    expect(verifyWebhookSignature({ secret: SECRET, rawBody: RAW_BODY, signature: "zz".repeat(32), timestamp: ts, nowSeconds: now })).toEqual({
      valid: false,
      reason: "signature_invalid",
    });
    expect(verifyWebhookSignature({ secret: SECRET, rawBody: RAW_BODY, signature: "abcd", timestamp: ts, nowSeconds: now })).toEqual({
      valid: false,
      reason: "signature_invalid",
    });
  });

  it("rejette un horodatage expiré (plus de 300 s) ou trop en avance", () => {
    const signature = computeWebhookSignature(SECRET, ts, RAW_BODY);
    expect(verifyWebhookSignature({ secret: SECRET, rawBody: RAW_BODY, signature, timestamp: ts, nowSeconds: now + 301 })).toEqual({
      valid: false,
      reason: "timestamp_expired",
    });
    expect(verifyWebhookSignature({ secret: SECRET, rawBody: RAW_BODY, signature, timestamp: ts, nowSeconds: now - 301 })).toEqual({
      valid: false,
      reason: "timestamp_expired",
    });
  });

  it("honore une tolérance personnalisée", () => {
    const signature = computeWebhookSignature(SECRET, ts, RAW_BODY);
    expect(verifyWebhookSignature({ secret: SECRET, rawBody: RAW_BODY, signature, timestamp: ts, nowSeconds: now + 40, toleranceSeconds: 30 })).toEqual({
      valid: false,
      reason: "timestamp_expired",
    });
  });

  it("rejette les en-têtes manquants, un timestamp non numérique ou un secret vide", () => {
    const signature = computeWebhookSignature(SECRET, ts, RAW_BODY);
    expect(verifyWebhookSignature({ secret: SECRET, rawBody: RAW_BODY, signature: undefined, timestamp: ts, nowSeconds: now })).toEqual({
      valid: false,
      reason: "missing_headers",
    });
    expect(verifyWebhookSignature({ secret: SECRET, rawBody: RAW_BODY, signature, timestamp: undefined, nowSeconds: now })).toEqual({
      valid: false,
      reason: "missing_headers",
    });
    expect(verifyWebhookSignature({ secret: "", rawBody: RAW_BODY, signature, timestamp: ts, nowSeconds: now })).toEqual({
      valid: false,
      reason: "not_configured",
    });
    expect(verifyWebhookSignature({ secret: SECRET, rawBody: RAW_BODY, signature, timestamp: "12abc", nowSeconds: now })).toEqual({
      valid: false,
      reason: "timestamp_invalid",
    });
    expect(verifyWebhookSignature({ secret: SECRET, rawBody: RAW_BODY, signature, timestamp: "12345678901234567890", nowSeconds: now })).toEqual({
      valid: false,
      reason: "timestamp_invalid",
    });
  });

  it("est sensible à l'ordre exact des octets du corps brut", () => {
    const timestamp = String(now);
    const reordered = JSON.stringify({ data: { amount: 1304, id: "pay_123", status: "SUCCESS" }, event: "transaction.success" });
    const signature = sign(SECRET, timestamp, RAW_BODY);
    expect(verifyWebhookSignature({ secret: SECRET, rawBody: reordered, signature, timestamp, nowSeconds: now }).valid).toBe(false);
  });
});
