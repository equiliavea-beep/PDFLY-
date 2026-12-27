import { CanActivate, ExecutionContext, Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';

@Injectable()
export class WebhookGuard implements CanActivate {
  private readonly logger = new Logger(WebhookGuard.name);

  canActivate(context: ExecutionContext): boolean {
    try {
      const request = context.switchToHttp().getRequest();
      const body = request.body;
      
      if (!body || !body.event || !body.data) {
        this.logger.warn('Body webhook invalide : événements ou données manquants');
        return false;
      }

      const { event, data, timestamp } = body;
      
      // 1. Vérifier le timestamp (tolérance 300 secondes anti-rejet)
      const now = Date.now() / 1000;
      const age = now - timestamp;
      
      if (age > 300) {
        this.logger.warn(
          `Webhook trop ancien: age=${age}s (limite 300s) - possible attaque de rejeu`,
        );
        return false;
      }

      // 2. Vérifier la signature HMAC-SHA256
      const signature = request.headers['x-saspay-signature'];
      if (!signature) {
        this.logger.warn('Signature webhook manquante');
        return false;
      }

      // Construire le payload de signature : ${timestamp}.${corps brut}
      const payload = `${timestamp}.${JSON.stringify(body.data)}`;
      
      // Récupérer la clé secrète depuis la config
      // Dans un vrai environnement, on lirait configService
      const webhookSecret = process.env.SASPAY_WEBHOOK_SECRET;
      if (!webhookSecret) {
        this.logger.error('SASPAY_WEBHOOK_SECRET non configuré en environnement');
        return false;
      }
      
      const expectedHmac = crypto
        .createHmac('sha256', webhookSecret)
        .update(payload)
        .digest('hex');

      // Comparaison sécurisée en temps constant
      const isValid = crypto.timingSafeEqual(
        Buffer.from(signature, 'hex'),
        Buffer.from(expectedHmac, 'hex'),
      );

      if (!isValid) {
        this.logger.error(
          `Signature webhook invalide - attendu: ${expectedHmac}, reçu: ${signature}`,
        );
        return false;
      }

      this.logger.log(`Webhook valide - événement: ${event.timestamp}, signature: OK`);
      return true;
    } catch (error) {
      this.logger.error(`Erreur lors de la validation du webhook: ${error.message}`);
      return false;
    }
  }
}