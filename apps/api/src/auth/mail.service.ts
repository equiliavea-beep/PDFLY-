import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import nodemailer, { type Transporter } from "nodemailer";

@Injectable()
export class MailService {
  private readonly logger = new Logger("MailService");
  private readonly driver: "console" | "smtp";
  private readonly transporter: Transporter | null = null;
  private readonly from: string;

  constructor(private readonly config: ConfigService) {
    this.driver = this.config.get<"console" | "smtp">("MAIL_DRIVER") ?? "console";
    this.from = this.config.get<string>("MAIL_FROM") ?? "PDFly Flow <no-reply@pdfly.local>";
    if (this.driver === "smtp") {
      const user = this.config.get<string>("SMTP_USER") ?? "";
      const pass = this.config.get<string>("SMTP_PASS") ?? "";
      this.transporter = nodemailer.createTransport({
        host: this.config.get<string>("SMTP_HOST"),
        port: Number(this.config.get("SMTP_PORT") ?? 587),
        secure: String(this.config.get("SMTP_SECURE")) === "true",
        auth: user ? { user, pass } : undefined,
      });
    }
  }

  private async send(to: string, subject: string, text: string): Promise<void> {
    if (this.driver === "console" || !this.transporter) {
      // Mode développement uniquement (bloqué en production par la validation d'environnement).
      this.logger.log(`[mail:console] to=${to} | subject=${subject} | body=${text.replace(/\s+/g, " ").slice(0, 400)}`);
      return;
    }
    try {
      await this.transporter.sendMail({ from: this.from, to, subject, text });
    } catch (error) {
      this.logger.error(`Échec d'envoi d'email : ${String(error)}`);
      throw new ServiceUnavailableException({
        message: "Impossible d'envoyer l'email pour le moment. Réessayez dans quelques instants.",
        code: "MAIL_SEND_FAILED",
      });
    }
  }

  async sendOtp(to: string, fullName: string, code: string, ttlMinutes: number): Promise<void> {
    const text = [
      `Bonjour ${fullName || ""},`,
      "",
      `Votre code de vérification PDFly Flow est : ${code}`,
      `Il expire dans ${ttlMinutes} minutes.`,
      "",
      "Si vous n'êtes pas à l'origine de cette inscription, ignorez cet email.",
    ].join("\n");
    await this.send(to, "PDFly Flow — Votre code de vérification", text);
  }

  async sendPasswordReset(to: string, fullName: string, resetUrl: string): Promise<void> {
    const text = [
      `Bonjour ${fullName || ""},`,
      "",
      "Vous avez demandé la réinitialisation de votre mot de passe PDFly Flow.",
      `Ouvrez ce lien (valable 1 heure) : ${resetUrl}`,
      "",
      "Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.",
    ].join("\n");
    await this.send(to, "PDFly Flow — Réinitialisation du mot de passe", text);
  }
}
