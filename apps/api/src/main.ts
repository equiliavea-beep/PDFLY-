import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { randomUUID } from "crypto";
import { existsSync } from "fs";
import { join, resolve } from "path";
import type { NextFunction, Request, Response } from "express";
import { AppModule } from "./app.module";
import { resolveCorsOrigins, validateEnv } from "./config/env";

async function bootstrap(): Promise<void> {
  const logger = new Logger("Bootstrap");
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
    bodyParser: true,
  });
  const config = app.get(ConfigService);
  const env = validateEnv(process.env as Record<string, unknown>);

  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(cookieParser());

  // Journalisation HTTP structurée (sans corps ni secrets).
  app.use((req: Request, res: Response, next: NextFunction) => {
    const requestId = String(req.headers["x-request-id"] ?? randomUUID());
    res.setHeader("x-request-id", requestId);
    const startedAt = Date.now();
    res.on("finish", () => {
      const path = (req.originalUrl ?? req.url ?? "").split("?")[0];
      if (path.startsWith("/api/docs")) return;
      const user = (req as Request & { user?: { id: string } }).user;
      logger.log(
        JSON.stringify({
          event: "http.request",
          requestId,
          method: req.method,
          path,
          status: res.statusCode,
          durationMs: Date.now() - startedAt,
          userId: user?.id ?? null,
        }),
      );
    });
    next();
  });

  app.enableCors({
    origin: resolveCorsOrigins(env),
    credentials: true,
    exposedHeaders: ["Content-Disposition", "x-request-id"],
  });
  app.setGlobalPrefix("api/v1");

  const swaggerConfig = new DocumentBuilder()
    .setTitle("PDFly Flow API")
    .setDescription(
      "API REST du SaaS PDFly Flow : authentification, droits et quotas, outils PDF, modèles, PDFly AI, paiements SasPay et administration.",
    )
    .setVersion("1.0.0")
    .addBearerAuth({ type: "http", scheme: "bearer", bearerFormat: "JWT", description: "Jeton d'accès (15 min). Le refresh token est stocké dans un cookie httpOnly." })
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup("api/docs", app, document, {
    swaggerOptions: { persistAuthorization: true },
  });

  // Optionnel: servir le frontend buildé (déploiement single-origin).
  const webDist = resolve(process.cwd(), process.env.WEB_DIST_DIR || "apps/web/dist");
  if (existsSync(webDist)) {
    app.useStaticAssets(webDist, { index: false });
    const indexHtml = join(webDist, "index.html");
    app.use((req: Request, res: Response, next: NextFunction) => {
      const pth = req.originalUrl ?? req.url ?? "";
      if (pth.startsWith("/api/")) return next();
      if (req.method !== "GET" && req.method !== "HEAD") return next();
      if (existsSync(indexHtml)) return res.sendFile(indexHtml);
      return next();
    });
    logger.log(`Frontend statique servi depuis ${webDist}`);
  }

  const port = Number(config.get("API_PORT") ?? env.API_PORT ?? 4000);
  await app.listen(port, "0.0.0.0");
  logger.log(`PDFly Flow API démarrée sur http://localhost:${port}/api/v1 (Swagger : /api/docs)`);
}

void bootstrap().catch((error) => {
  // eslint-disable-next-line no-console
  console.error("Échec du démarrage de l'API :", error);
  process.exit(1);
});
