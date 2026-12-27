import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class SasPayService {
  private readonly logger = new Logger(SasPayService.name);

  constructor(private configService: ConfigService) {}

  /**
   * Initialiser un nouveau paiement SasPay
   */
  async initatePayment(plan: string, amount: string, currency: string, reference: string): Promise<any> {
    const baseUrl = this.configService.get('SASPAY_BASE_URL');
    const apiKey = this.configService.get('SASPAY_API_KEY');

    if (!baseUrl || !apiKey) {
      this.logger.error('Configuration SasPay incomplète - URLs ou clés manquantes');
      throw new Error('Configuration SasPay incomplète');
    }

    const body = {
      plan,
      amount,
      currency,
      reference,
    };

    try {
      const response = await fetch(`${baseUrl}/checkout`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errorText = await response.text();
        this.logger.error(`Erreur SasPay checkout: ${response.status} - ${errorText}`);
        throw new Error(`Erreur SasPay: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      this.logger.error(`Erreur lors de l'initialisation du paiement SasPay: ${error.message}`);
      throw error;
    }
  }

  /**
   * Vérifier le statut d'un paiement SasPay
   */
  async verifyPayment(paymentId: string): Promise<any> {
    const baseUrl = this.configService.get('SASPAY_BASE_URL');
    const apiKey = this.configService.get('SASPAY_API_KEY');

    if (!baseUrl || !apiKey) {
      throw new Error('Configuration SasPay incomplète');
    }

    try {
      const response = await fetch(`${baseUrl}/payments/${paymentId}/verify/`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        this.logger.error(`Erreur SasPay verify: ${response.status} - ${errorText}`);
        throw new Error(`Erreur SasPay verify: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      this.logger.error(`Erreur lors de la vérification SasPay: ${error.message}`);
      throw error;
    }
  }

  /**
   * Traiter un transfert de portefeuille completed
   */
  async handleWalletTransferCompleted(event: any): Promise<void> {
    const data = event.data;
    this.logger.log(`Traitement transfert portefeuille: ${data.reference}`);

    // Ici, on pourrait mettre à jour les soldes des utilisateurs
    // selon le type de transfert (BJ -> CM, etc.)
    // TODO: Implémenter la mise à jour des soldes
  }
}