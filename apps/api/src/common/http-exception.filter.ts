import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { Request, Response } from "express";

/** Enveloppe d'erreur uniforme : { statusCode, code?, message, errors? }. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger("ExceptionFilter");

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { user?: { id: string } }>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = "INTERNAL_ERROR";
    let message: string | string[] = "Une erreur interne est survenue.";
    let errors: unknown;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === "string") {
        message = body;
      } else if (body && typeof body === "object") {
        const b = body as { message?: string | string[]; code?: string; errors?: unknown };
        if (b.message) message = b.message;
        if (b.code) code = b.code;
        if (b.errors) errors = b.errors;
      }
      if (code === "INTERNAL_ERROR") code = `HTTP_${status}`;
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === "P2002") {
        status = HttpStatus.CONFLICT;
        code = "CONFLICT";
        message = "Cette ressource existe déjà.";
      } else if (exception.code === "P2025") {
        status = HttpStatus.NOT_FOUND;
        code = "NOT_FOUND";
        message = "Ressource introuvable.";
      } else {
        status = HttpStatus.BAD_REQUEST;
        code = "DATABASE_ERROR";
        message = "Requête base de données invalide.";
      }
    } else if (exception instanceof Prisma.PrismaClientValidationError) {
      status = HttpStatus.BAD_REQUEST;
      code = "DATABASE_ERROR";
      message = "Requête invalide.";
    }

    if (status >= 500) {
      this.logger.error(
        JSON.stringify({
          event: "http.error",
          method: request.method,
          path: request.originalUrl,
          status,
          userId: request.user?.id,
          message: exception instanceof Error ? exception.message : String(exception),
        }),
      );
      if (process.env.NODE_ENV === "production") {
        message = "Une erreur interne est survenue.";
        code = "INTERNAL_ERROR";
      }
    }

    const payload: Record<string, unknown> = { statusCode: status, code, message };
    if (errors) payload.errors = errors;
    if (response.headersSent) return;
    response.status(status).json(payload);
  }
}
