import {
  Controller,
  Post,
  Body,
  HttpCode,
  UseGuards,
} from '@nestjs/common';
import { SasPayService } from './sasay.service';
import { WebhookGuard } from './sasay.webhook.guard';

@Controller('saspay')
export class SasPayWebhookController {
  constructor(private readonly sasPayService: SasPayService) {}

  @Post('transaction.success')
  @HttpCode(200)
  @UseGuards(WebhookGuard)
  async handleTransactionSuccess(@Body() body: any) {
    const { event, data } = body;

    this.logger = new Logger(SasPayWebhookController.name);
    this.logger.log(`Webhook SasPay reçu - événement: ${event.name}`);

    // Traiter le type d'événement
    switch (event.name) {
      case 'transaction.success':
        await this.sasPayService.handleTransactionSuccess(body);
        break;
      case 'wallet_transfer.completed':
        await this.sasPayService.handleWalletTransferCompleted(body);
        break;
      default:
        this.logger.log(`Événement SasPay non géré: ${event.name}`);
    }

    return { status: 'ok', message: 'Webhook traité avec succès' };
  }
}