import { z } from "zod";

const boolString = z
  .string()
  .optional()
  .transform((v) => (v ?? "").toLowerCase() === "true");

export const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    API_PUBLIC_URL: z.string().url().default("http://localhost:4000"),
    FRONTEND_URL: z.string().url().default("http://localhost:5173"),
    CORS_ORIGINS: z.string().default("http://localhost:5173"),
    DATABASE_URL: z.string().min(10, "DATABASE_URL requis"),
    JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET doit contenir au moins 32 caractères"),
    JWT_REFRESH_SECRET: z.string().min(32, "JWT_REFRESH_SECRET doit contenir au moins 32 caractères"),
    JWT_ACCESS_TTL: z.string().default("900s"),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
    OTP_TTL_MINUTES: z.coerce.number().int().min(1).max(60).default(10),
    MAIL_DRIVER: z.enum(["console", "smtp"]).default("console"),
    AUTH_EXPOSE_DEV_CODES: boolString,
    MAIL_FROM: z.string().default("PDFly Flow <no-reply@pdfly.local>"),
    SMTP_HOST: z.string().optional().default(""),
    SMTP_PORT: z.coerce.number().int().optional().default(587),
    SMTP_SECURE: boolString,
    SMTP_USER: z.string().optional().default(""),
    SMTP_PASS: z.string().optional().default(""),
    GOOGLE_CLIENT_ID: z.string().optional().default(""),
    GOOGLE_CLIENT_SECRET: z.string().optional().default(""),
    STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
    STORAGE_LOCAL_DIR: z.string().default(".storage"),
    STORAGE_SIGNING_SECRET: z.string().default(""),
    S3_ENDPOINT: z.string().optional().default(""),
    S3_PUBLIC_ENDPOINT: z.string().optional().default(""),
    S3_REGION: z.string().optional().default("us-east-1"),
    S3_BUCKET: z.string().optional().default(""),
    S3_ACCESS_KEY_ID: z.string().optional().default(""),
    S3_SECRET_ACCESS_KEY: z.string().optional().default(""),
    S3_FORCE_PATH_STYLE: z.string().optional().default("true"),
    SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(60).max(604800).default(900),
    REDIS_URL: z.string().optional().default(""),
    QUEUE_NAME: z.string().default("pdfly-jobs"),
    QUEUE_DRIVER: z.enum(["bullmq", "inline"]).optional(),
    WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(32).default(2),
    SASPAY_API_KEY: z.string().default(""),
    SASPAY_BASE_URL: z.string().url().default("https://api.saspay.me/api/v1"),
    SASPAY_WEBHOOK_SECRET: z.string().default(""),
    SASPAY_WEBHOOK_TOLERANCE_SECONDS: z.coerce.number().int().min(30).max(300).default(300),
    AI_API_KEY: z.string().default(""),
    AI_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
    AI_MODEL: z.string().default("gpt-4o-mini"),
    AI_MAX_INPUT_CHARS: z.coerce.number().int().min(1000).max(400000).default(60000),
    AI_TIMEOUT_MS: z.coerce.number().int().min(5000).max(300000).default(60000),
    ADMIN_BOOTSTRAP_EMAIL: z.string().optional().default(""),
    ADMIN_BOOTSTRAP_PASSWORD: z.string().optional().default(""),
  })
  .superRefine((env, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    if (env.STORAGE_DRIVER === "s3" && (!env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY)) {
      issue("STORAGE_DRIVER", "STORAGE_DRIVER=s3 exige S3_BUCKET, S3_ACCESS_KEY_ID et S3_SECRET_ACCESS_KEY.");
    }
    if (env.STORAGE_DRIVER === "local" && env.STORAGE_SIGNING_SECRET.length < 16) {
      issue("STORAGE_SIGNING_SECRET", "STORAGE_SIGNING_SECRET (16 caractères minimum) requis avec STORAGE_DRIVER=local.");
    }
    if (env.NODE_ENV === "production") {
      if (env.JWT_ACCESS_SECRET.includes("change-me") || env.JWT_REFRESH_SECRET.includes("change-me")) {
        issue("JWT_ACCESS_SECRET", "Remplacez les secrets JWT par défaut avant la production.");
      }
      if (env.MAIL_DRIVER === "console") {
        issue("MAIL_DRIVER", "MAIL_DRIVER=smtp est requis en production (pas d'OTP dans les logs).");
      }
      if (env.AUTH_EXPOSE_DEV_CODES) {
        issue("AUTH_EXPOSE_DEV_CODES", "AUTH_EXPOSE_DEV_CODES doit être false en production.");
      }
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): AppEnv {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(" | ");
    throw new Error(`Configuration d'environnement invalide — ${details}`);
  }
  return parsed.data;
}

/** Origines CORS autorisées (séparées par des virgules) + URL frontend. */
export function resolveCorsOrigins(env: AppEnv): string[] {
  const list = env.CORS_ORIGINS.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!list.includes(env.FRONTEND_URL)) list.push(env.FRONTEND_URL);
  return list;
}
