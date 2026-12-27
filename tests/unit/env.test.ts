import { describe, expect, it } from "vitest";
import { resolveCorsOrigins, validateEnv } from "../../apps/api/src/config/env";

const BASE = {
  DATABASE_URL: "postgresql://pdfly:pdfly@localhost:5432/pdfly?schema=public",
  JWT_ACCESS_SECRET: "a".repeat(48),
  JWT_REFRESH_SECRET: "b".repeat(48),
  STORAGE_SIGNING_SECRET: "c".repeat(32),
};

describe("validation de l'environnement API", () => {
  it("accepte une configuration de développement minimale avec les valeurs par défaut", () => {
    const env = validateEnv({ ...BASE });
    expect(env.NODE_ENV).toBe("development");
    expect(env.API_PORT).toBe(4000);
    expect(env.STORAGE_DRIVER).toBe("local");
    expect(env.QUEUE_DRIVER).toBeUndefined();
    expect(env.SASPAY_BASE_URL).toBe("https://api.saspay.me/api/v1");
    expect(env.SASPAY_WEBHOOK_TOLERANCE_SECONDS).toBe(300);
    expect(env.AUTH_EXPOSE_DEV_CODES).toBe(false);
    expect(env.AI_MAX_INPUT_CHARS).toBe(60000);
    expect(env.AI_API_KEY).toBe("");
  });

  it("rejette des secrets JWT absents ou trop courts", () => {
    expect(() => validateEnv({ ...BASE, JWT_ACCESS_SECRET: "court" })).toThrow(/JWT_ACCESS_SECRET/);
    expect(() => validateEnv({ ...BASE, JWT_REFRESH_SECRET: undefined })).toThrow(/JWT_REFRESH_SECRET/);
    expect(() => validateEnv({ ...BASE, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
  });

  it("exige un secret de signature pour le stockage local", () => {
    expect(() => validateEnv({ ...BASE, STORAGE_SIGNING_SECRET: "trop-court" })).toThrow(/STORAGE_SIGNING_SECRET/);
    expect(() => validateEnv({ ...BASE, STORAGE_SIGNING_SECRET: "" })).toThrow(/STORAGE_SIGNING_SECRET/);
  });

  it("exige la configuration S3 complète quand STORAGE_DRIVER=s3", () => {
    expect(() => validateEnv({ ...BASE, STORAGE_DRIVER: "s3" })).toThrow(/S3_BUCKET/);
    const env = validateEnv({
      ...BASE,
      STORAGE_DRIVER: "s3",
      S3_BUCKET: "pdfly",
      S3_ACCESS_KEY_ID: "key",
      S3_SECRET_ACCESS_KEY: "secret",
    });
    expect(env.STORAGE_DRIVER).toBe("s3");
    expect(env.S3_FORCE_PATH_STYLE).toBe("true");
  });

  it("interdit les réglages de développement en production", () => {
    const prod = {
      ...BASE,
      NODE_ENV: "production",
      MAIL_DRIVER: "smtp",
      SMTP_HOST: "smtp.example.com",
      SMTP_USER: "user",
      SMTP_PASS: "pass",
    };
    expect(validateEnv(prod).NODE_ENV).toBe("production");

    expect(() => validateEnv({ ...prod, MAIL_DRIVER: "console" })).toThrow(/MAIL_DRIVER/);
    expect(() => validateEnv({ ...prod, AUTH_EXPOSE_DEV_CODES: "true" })).toThrow(/AUTH_EXPOSE_DEV_CODES/);
    expect(() =>
      validateEnv({ ...prod, JWT_ACCESS_SECRET: "change-me-access-secret-min-32-chars-please" }),
    ).toThrow(/secrets JWT par défaut/);
    expect(() =>
      validateEnv({ ...prod, JWT_REFRESH_SECRET: "change-me-refresh-secret-min-32-chars-please" }),
    ).toThrow(/secrets JWT par défaut/);
  });

  it("rejette une URL ou un port invalide", () => {
    expect(() => validateEnv({ ...BASE, API_PORT: "99999" })).toThrow(/API_PORT/);
    expect(() => validateEnv({ ...BASE, FRONTEND_URL: "pas-une-url" })).toThrow(/FRONTEND_URL/);
    expect(() => validateEnv({ ...BASE, QUEUE_DRIVER: "redis" })).toThrow(/QUEUE_DRIVER/);
    expect(() => validateEnv({ ...BASE, SASPAY_WEBHOOK_TOLERANCE_SECONDS: "900" })).toThrow(/SASPAY_WEBHOOK_TOLERANCE_SECONDS/);
  });

  it("calcule les origines CORS autorisées", () => {
    const env = validateEnv({ ...BASE, FRONTEND_URL: "https://app.example.com", CORS_ORIGINS: "https://admin.example.com, https://app.example.com" });
    expect(resolveCorsOrigins(env)).toEqual(["https://admin.example.com", "https://app.example.com"]);
    const env2 = validateEnv({ ...BASE });
    expect(resolveCorsOrigins(env2)).toContain("http://localhost:5173");
  });
});
