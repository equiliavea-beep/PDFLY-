import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Payment } from './payment.entity';
import { PaymentService } from './payment.service';
import { SasPayService } from './sasay.service';
import { WebhookGuard } from './sasay.webhook.guard';
import { SasPayWebhookController } from './sasay.webhook.controller';
import { SasPayWebhookController as SasPayController } from './sasay.webhook.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Payment])],
  controllers: [PaymentController, SasPayController],
  providers: [PaymentService, SasPayService, WebhookGuard],
  exports: [PaymentService, WebhookGuard, SasPayService],
})
export class PaymentsModule {}