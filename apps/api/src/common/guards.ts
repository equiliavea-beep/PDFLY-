import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import type { Request } from "express";
import { PrismaService } from "../prisma/prisma.service";
import { ADMIN_ONLY_KEY, ALLOW_UNVERIFIED_KEY, IS_PUBLIC_KEY, type AuthUser } from "./auth-user";

interface AccessTokenPayload {
  sub: string;
  email: string;
  role: string;
  typ: "access";
}

/**
 * Vérifie le jeton d'accès Bearer puis recharge l'utilisateur depuis la base :
 * le rôle et le statut de vérification ne sont jamais faire confiance au frontend.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const header = request.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      throw new UnauthorizedException({ message: "Authentification requise.", code: "AUTH_REQUIRED" });
    }
    const token = header.slice(7).trim();
    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, {
        secret: this.config.get<string>("JWT_ACCESS_SECRET"),
      });
    } catch {
      throw new UnauthorizedException({ message: "Session expirée. Reconnectez-vous.", code: "TOKEN_INVALID" });
    }
    if (!payload || payload.typ !== "access" || !payload.sub) {
      throw new UnauthorizedException({ message: "Jeton invalide.", code: "TOKEN_INVALID" });
    }
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, fullName: true, role: true, emailVerified: true },
    });
    if (!user) {
      throw new UnauthorizedException({ message: "Compte introuvable.", code: "USER_NOT_FOUND" });
    }
    const allowUnverified = this.reflector.getAllAndOverride<boolean>(ALLOW_UNVERIFIED_KEY, targets);
    if (!user.emailVerified && !allowUnverified) {
      throw new ForbiddenException({
        message: "Vérifiez votre adresse email pour continuer.",
        code: "EMAIL_NOT_VERIFIED",
      });
    }
    request.user = user as AuthUser;
    return true;
  }
}

/** Contrôle serveur des routes administrateur (jamais uniquement côté client). */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const adminOnly = this.reflector.getAllAndOverride<boolean>(ADMIN_ONLY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!adminOnly) return true;
    const request = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    if (!request.user || request.user.role !== "admin") {
      throw new ForbiddenException({ message: "Accès réservé aux administrateurs.", code: "ADMIN_REQUIRED" });
    }
    return true;
  }
}
