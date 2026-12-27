import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { OAuth2Client } from "google-auth-library";
import bcrypt from "bcryptjs";
import { randomInt } from "crypto";
import type { EntitlementSummary, PublicUser } from "@pdfly/shared";
import { ActivityService } from "../activity/activity.module";
import { randomToken, safeStringEqual, sha256Hex } from "../common/crypto";
import { EntitlementsService } from "../entitlements/entitlements.module";
import { PrismaService } from "../prisma/prisma.service";
import { MailService } from "./mail.service";

const OTP_MAX_ATTEMPTS = 5;
const BCRYPT_ROUNDS = 10;

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  user: PublicUser;
}

interface UserRow {
  id: string;
  email: string;
  fullName: string;
  role: "user" | "admin";
  emailVerified: boolean;
  createdAt: Date;
}

function serializeUser(user: UserRow): PublicUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    emailVerified: user.emailVerified,
    createdAt: user.createdAt.toISOString(),
  };
}

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
    private readonly entitlements: EntitlementsService,
    private readonly activity: ActivityService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.bootstrapAdmin();
  }

  /** Crée le compte admin initial si ADMIN_BOOTSTRAP_EMAIL + ADMIN_BOOTSTRAP_PASSWORD sont fournis. */
  private async bootstrapAdmin(): Promise<void> {
    const email = (this.config.get<string>("ADMIN_BOOTSTRAP_EMAIL") ?? "").trim().toLowerCase();
    const password = this.config.get<string>("ADMIN_BOOTSTRAP_PASSWORD") ?? "";
    if (!email || !password) return;
    if (password.length < 10) {
      this.logger.warn("ADMIN_BOOTSTRAP_PASSWORD trop court (10 caractères minimum) : bootstrap ignoré.");
      return;
    }
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      if (existing.role !== "admin" || !existing.emailVerified) {
        await this.prisma.user.update({ where: { id: existing.id }, data: { role: "admin", emailVerified: true } });
        this.logger.log(`Compte admin promu : ${email}`);
      }
      return;
    }
    await this.prisma.user.create({
      data: {
        email,
        fullName: "Administrateur PDFly",
        role: "admin",
        emailVerified: true,
        passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS),
      },
    });
    this.logger.log(`Compte admin initial créé : ${email}`);
  }

  private exposesDevCodes(): boolean {
    return (
      String(this.config.get("AUTH_EXPOSE_DEV_CODES")) === "true" && this.config.get<string>("NODE_ENV") !== "production"
    );
  }

  private async hashOtp(code: string): Promise<string> {
    return sha256Hex(`pdfly-otp:${code}`);
  }

  private async createOtp(userId: string, email: string, fullName: string): Promise<string> {
    const ttl = Number(this.config.get("OTP_TTL_MINUTES") ?? 10);
    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    await this.prisma.emailOtp.updateMany({ where: { userId, consumedAt: null }, data: { consumedAt: new Date() } });
    await this.prisma.emailOtp.create({
      data: { userId, codeHash: await this.hashOtp(code), expiresAt: new Date(Date.now() + ttl * 60_000) },
    });
    await this.mail.sendOtp(email, fullName, code, ttl);
    return code;
  }

  private async issueTokens(user: UserRow): Promise<AuthTokens> {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email, role: user.role, typ: "access" },
      {
        secret: this.config.get<string>("JWT_ACCESS_SECRET"),
        // La valeur ("900s", "15m"…) est interprétée par jsonwebtoken à l'exécution.
        expiresIn: (this.config.get<string>("JWT_ACCESS_TTL") ?? "900s") as unknown as number,
      },
    );
    const refreshToken = randomToken(48);
    const days = Number(this.config.get("REFRESH_TOKEN_TTL_DAYS") ?? 30);
    await this.prisma.refreshToken.create({
      data: { userId: user.id, tokenHash: sha256Hex(refreshToken), expiresAt: new Date(Date.now() + days * 86_400_000) },
    });
    return { accessToken, refreshToken, user: serializeUser(user) };
  }

  async register(input: { email: string; password: string; fullName: string }): Promise<{
    requiresVerification: true;
    email: string;
    devCode?: string;
  }> {
    const existing = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (existing?.emailVerified) {
      throw new ConflictException({ message: "Un compte existe déjà avec cet email.", code: "EMAIL_ALREADY_USED" });
    }
    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    let user: UserRow;
    if (existing) {
      user = await this.prisma.user.update({
        where: { id: existing.id },
        data: { fullName: input.fullName, passwordHash },
      });
    } else {
      user = await this.prisma.user.create({
        data: { email: input.email, fullName: input.fullName, passwordHash },
      });
    }
    const code = await this.createOtp(user.id, user.email, user.fullName);
    await this.activity.log({ userId: user.id, action: "auth.registered", details: { email: user.email } });
    // Le code n'est exposé au client qu'en développement si AUTH_EXPOSE_DEV_CODES=true (jamais en production).
    return { requiresVerification: true, email: user.email, ...(this.exposesDevCodes() ? { devCode: code } : {}) };
  }

  async verifyOtp(email: string, code: string): Promise<AuthTokens> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new BadRequestException({ message: "Code de vérification invalide.", code: "OTP_INVALID" });
    if (user.emailVerified) throw new BadRequestException({ message: "Cet email est déjà vérifié.", code: "ALREADY_VERIFIED" });
    const otp = await this.prisma.emailOtp.findFirst({
      where: { userId: user.id, consumedAt: null },
      orderBy: { createdAt: "desc" },
    });
    if (!otp || otp.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException({ message: "Code expiré ou introuvable. Demandez un nouveau code.", code: "OTP_EXPIRED" });
    }
    if (otp.attempts >= OTP_MAX_ATTEMPTS) {
      throw new BadRequestException({ message: "Trop de tentatives. Demandez un nouveau code.", code: "OTP_TOO_MANY_ATTEMPTS" });
    }
    const candidate = await this.hashOtp(code);
    if (!safeStringEqual(candidate, otp.codeHash)) {
      await this.prisma.emailOtp.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
      throw new BadRequestException({ message: "Code de vérification invalide.", code: "OTP_INVALID" });
    }
    await this.prisma.$transaction([
      this.prisma.emailOtp.update({ where: { id: otp.id }, data: { consumedAt: new Date(), attempts: { increment: 1 } } }),
      this.prisma.user.update({ where: { id: user.id }, data: { emailVerified: true } }),
      this.prisma.notification.create({
        data: {
          userId: user.id,
          title: "Bienvenue sur PDFly Flow",
          message: "Votre compte est activé. Le plan Free inclut 20 traitements et 5 crédits PDFly AI par mois.",
        },
      }),
    ]);
    await this.activity.log({ userId: user.id, action: "auth.email_verified" });
    return this.issueTokens({ ...user, emailVerified: true });
  }

  async resendOtp(email: string): Promise<{ sent: true }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.emailVerified) {
      // Réponse générique pour ne pas révéler l'existence du compte.
      return { sent: true };
    }
    const last = await this.prisma.emailOtp.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
    if (last && Date.now() - last.createdAt.getTime() < 60_000) {
      throw new HttpException(
        { message: "Veuillez patienter 60 secondes avant de demander un nouveau code.", code: "OTP_RATE_LIMITED" },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    await this.createOtp(user.id, user.email, user.fullName);
    return { sent: true };
  }

  async login(email: string, password: string): Promise<AuthTokens> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    const genericError = new UnauthorizedException({ message: "Email ou mot de passe incorrect.", code: "INVALID_CREDENTIALS" });
    if (!user || !user.passwordHash) throw genericError;
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) throw genericError;
    if (!user.emailVerified) {
      throw new ForbiddenException({
        message: "Votre email n'est pas encore vérifié. Saisissez le code reçu ou demandez un nouveau code.",
        code: "EMAIL_NOT_VERIFIED",
      });
    }
    await this.activity.log({ userId: user.id, action: "auth.login" });
    return this.issueTokens(user);
  }

  async refresh(refreshToken: string | undefined): Promise<AuthTokens> {
    if (!refreshToken) {
      throw new UnauthorizedException({ message: "Session expirée. Reconnectez-vous.", code: "REFRESH_MISSING" });
    }
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256Hex(refreshToken) },
      include: { user: true },
    });
    if (!stored || stored.revokedAt || stored.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException({ message: "Session expirée. Reconnectez-vous.", code: "REFRESH_INVALID" });
    }
    if (!stored.user.emailVerified) {
      throw new ForbiddenException({ message: "Vérifiez votre adresse email pour continuer.", code: "EMAIL_NOT_VERIFIED" });
    }
    await this.prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
    return this.issueTokens(stored.user);
  }

  async logout(refreshToken: string | undefined): Promise<{ success: true }> {
    if (refreshToken) {
      await this.prisma.refreshToken
        .updateMany({ where: { tokenHash: sha256Hex(refreshToken), revokedAt: null }, data: { revokedAt: new Date() } })
        .catch(() => undefined);
    }
    return { success: true };
  }

  async forgotPassword(email: string): Promise<{ sent: true; devResetUrl?: string }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) return { sent: true };
    const token = randomToken(32);
    await this.prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash: sha256Hex(token), expiresAt: new Date(Date.now() + 60 * 60_000) },
    });
    const resetUrl = `${this.config.get<string>("FRONTEND_URL")}/reset-password?token=${encodeURIComponent(token)}`;
    await this.mail.sendPasswordReset(user.email, user.fullName, resetUrl);
    await this.activity.log({ userId: user.id, action: "auth.password_reset_requested" });
    return this.exposesDevCodes() ? { sent: true, devResetUrl: resetUrl } : { sent: true };
  }

  async resetPassword(token: string, password: string): Promise<{ success: true }> {
    const stored = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: sha256Hex(token) },
      include: { user: true },
    });
    if (!stored || stored.usedAt || stored.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException({ message: "Lien de réinitialisation invalide ou expiré.", code: "RESET_TOKEN_INVALID" });
    }
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: stored.userId }, data: { passwordHash, emailVerified: true } }),
      this.prisma.passwordResetToken.update({ where: { id: stored.id }, data: { usedAt: new Date() } }),
      this.prisma.refreshToken.updateMany({ where: { userId: stored.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
      this.prisma.notification.create({
        data: { userId: stored.userId, title: "Mot de passe modifié", message: "Votre mot de passe a été réinitialisé avec succès." },
      }),
    ]);
    await this.activity.log({ userId: stored.userId, action: "auth.password_reset" });
    return { success: true };
  }

  googleEnabled(): boolean {
    return Boolean(this.config.get<string>("GOOGLE_CLIENT_ID"));
  }

  async googleLogin(credential: string): Promise<AuthTokens> {
    const clientId = this.config.get<string>("GOOGLE_CLIENT_ID");
    if (!clientId) {
      throw new ServiceUnavailableException({
        message: "La connexion Google n'est pas configurée sur cette instance.",
        code: "GOOGLE_NOT_CONFIGURED",
      });
    }
    let payload: { email?: string; email_verified?: boolean; name?: string; sub?: string } | undefined;
    try {
      const client = new OAuth2Client(clientId);
      const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException({ message: "Connexion Google refusée. Réessayez.", code: "GOOGLE_TOKEN_INVALID" });
    }
    if (!payload?.email || !payload.sub || payload.email_verified === false) {
      throw new UnauthorizedException({ message: "Adresse Google non vérifiée.", code: "GOOGLE_EMAIL_UNVERIFIED" });
    }
    const email = payload.email.toLowerCase();
    let user = await this.prisma.user.findFirst({ where: { OR: [{ googleId: payload.sub }, { email }] } });
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email,
          fullName: (payload.name ?? email.split("@")[0] ?? "Utilisateur").slice(0, 100),
          googleId: payload.sub,
          emailVerified: true,
          role: "user",
        },
      });
      await this.prisma.notification.create({
        data: { userId: user.id, title: "Bienvenue sur PDFly Flow", message: "Votre compte Google est connecté." },
      });
    } else if (!user.googleId || !user.emailVerified) {
      user = await this.prisma.user.update({ where: { id: user.id }, data: { googleId: payload.sub, emailVerified: true } });
    }
    await this.activity.log({ userId: user.id, action: "auth.google_login" });
    return this.issueTokens(user);
  }

  async me(userId: string): Promise<{ user: PublicUser; entitlements: EntitlementSummary }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException({ message: "Compte introuvable.", code: "USER_NOT_FOUND" });
    return { user: serializeUser(user), entitlements: await this.entitlements.getSummary(user.id) };
  }
}
