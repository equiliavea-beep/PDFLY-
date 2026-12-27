import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Payment, PaymentStatus, ChargeMode } from './payment.entity';
import { Decimal } from '@decimal-js/decimal';
import { firstValueFrom } from 'rxjs';
import { HttpService } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);

  constructor(
    @InjectRepository(Payment)
    private paymentRepository: Repository<Payment>,
    private httpService: HttpService,
    private configService: ConfigService,
  ) {}

  async createPayment(
    userId: string,
    planId: string,
    amount: number,
    fee: number,
    netAmount: number,
    currency: string,
    chargeMode: ChargeMode,
  ): Promise<Payment> {
    const reference = `TXN-${new Date().getFullYear()}-${Math.floor(
      Math.random() * 1000000,
    )}`;

    const payment = this.paymentRepository.create({
      userId,
      planId,
      reference,
      amount,
      fee,
      netAmount,
      currency,
      status: 'PENDING',
      chargeMode,
    });

    const saved = await this.paymentRepository.save(payment);

    // Envoyer la requête à SasPay
    await this.initiateSasPayPayment(saved);

    return saved;
  }

  async initiateSasPayPayment(payment: Payment): Promise<void> {
    const sasPayApiKey = this.configService.get('SASPAY_API_KEY');
    const checkoutUrl = `${this.configService.get('SASPAY_BASE_URL')}/checkout`;

    const body = {
      plan: payment.planId,
      amount: payment.amount.toString(),
      currency: payment.currency,
      reference: payment.reference,
      callbackUrl: `${this.configService.get('APP_URL')}/api/v1/payments/saspay/transaction.success`,
      returnUrl: `${this.configService.get('APP_URL')}/payment/success`,
    };

    try {
      await firstValueFrom(
        this.httpService.post(checkoutUrl, body, {
          headers: {
            'Authorization': `Bearer ${sasPayApiKey}`,
            'Content-Type': 'application/json',
          },
        }),
      );
    } catch (error) {
      this.logger.error(
        `Erreur initialisation paiement SasPay: ${error.message}`,
      );
      // Mettre à jour le statut en échec
      payment.status = 'FAILED';
      await this.paymentRepository.save(payment);
      throw error;
    }
  }

  async verifyPaymentByReference(reference: string): Promise<Payment> {
    // 1. Trouver la transaction en BDD par reference
    const payment = await this.paymentRepository.findOne({
      where: { reference },
    });

    if (!payment) {
      this.logger.error(`Payment introuvable pour reference: ${reference}`);
      throw new Error('Payment non trouvé');
    }

    // 2. Vérifier le statut auprès de SasPay avec GET /payments/{payment_id}/verify/
    const sasPayApiKey = this.configService.get('SASPAY_API_KEY');
    const verifyUrl = `${this.configService.get('SASPAY_BASE_URL')}/payments/${payment.sasPayPaymentId}/verify/`;

    try {
      const response = await firstValueFrom(
        this.httpService.get(verifyUrl, {
          headers: {
            'Authorization': `Bearer ${sasPayApiKey}`,
          },
        }),
      );

      const data = response.data || response;
      this.logger.log(
        `Verification SasPay - status: ${data.status}, amount: ${data.amount}`,
      );

      // 3. Contrôler le montant attendu
      if (parseFloat(data.amount) !== parseFloat(payment.amount)) {
        this.logger.error(
          `Montant mismatch: attendu ${payment.amount}, reçu ${data.amount}`,
        );
        payment.status = 'FAILED';
        await this.paymentRepository.save(payment);
        throw new Error(
          `Montant du paiement mismatch: attendu ${payment.amount}, reçu ${data.amount}`,
        );
      }

      // 4. Vérifier que le paiement correspond à l'utilisateur et au plan
      if (data.userId !== payment.userId) {
        this.logger.error(
          `User mismatch: payment userId=${data.userId}, payment DB userId=${payment.userId}`,
        );
        payment.status = 'FAILED';
        await this.paymentRepository.save(payment);
        throw new Error(
          `User mismatch: le paiement ne correspond pas à l'utilisateur`,
        );
      }

      // 5. Vérifier le statut SUCCESS
      if (data.status !== 'SUCCESS') {
        this.logger.error(
          `Payment status not SUCCESS: ${data.status}`,
        );
        payment.status = 'FAILED';
        await this.paymentRepository.save(payment);
        throw new Error(
          `Payment status not SUCCESS: ${data.status}`,
        );
      }

      // 6. Activer l'abonnement dans une transaction atomique
      await this.activateSubscriptionAtomically(payment);

      // 7. Marquer le paiement comme vérifié
      payment.verifiedAt = new Date();
      payment.status = 'VERIFIED';
      await this.paymentRepository.save(payment);

      this.logger.log(
        `Abonnement activé avec succès - paymentId: ${payment.id}`,
      );

      return payment;
    } catch (error) {
      this.logger.error(
        `Erreur verification paiement reference ${reference}: ${error.message}`,
      );
      // Ne pas activer l'abonnement en cas d'erreur
      if (payment.status !== 'FAILED') {
        payment.status = 'FAILED';
        await this.paymentRepository.save(payment);
      }
      throw error;
    }
  }

  private async activateSubscriptionAtomically(
    payment: Payment,
  ): Promise<void> {
    // Début d'une transaction atomique using query runner
    const queryRunner = this.paymentRepository.manager.connection.createQueryRunner();
    await queryRunner.startTransaction();

    try {
      // 1. Mettre à jour le statut du paiement
      payment.status = 'SUCCESS';
      payment.activatedAt = new Date();
      await queryRunner.manager.save(payment);

      // 2. Activer l'abonnement de l'utilisateur
      // TODO: Mettre à jour le plan de l'utilisateur en BDD
      // Example: await this.userService.activatePlan(payment.userId, payment.planId);
      this.logger.log(
        'Simulation activation abonnement - userId: ' + payment.userId,
      );

      // 3. Valider la transaction
      await queryRunner.commitTransaction();
      this.logger.log(
        'Transaction atomique réussie - abonnement activé',
      );
    } catch (err) {
      await queryRunner.rollbackTransaction();
      this.logger.error('Erreur transaction atomique: ', err);
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  async findByReference(reference: string): Promise<Payment | null> {
    return this.paymentRepository.findOne({ where: { reference } });
  }

  async findBySasPayId(sasPayId: string): Promise<Payment | null> {
    return this.paymentRepository.findOne({ where: { sasPayPaymentId: sasPayId } });
  }

  async getPendingPayments(): Promise<Payment[]> {
    return this.paymentRepository.find({
      where: { status: 'PENDING' },
      order: { createdAt: 'DESC' },
    });
  }

  async getUserPayments(userId: string): Promise<Payment[]> {
    return this.paymentRepository.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }
}