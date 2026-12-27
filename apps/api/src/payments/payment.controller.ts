import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { PaymentService } from './payment.service';
import { Payment } from './payment.entity';
import { Decimal } from '@decimal-js/decimal';

@Controller('api/v1/payments')
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  @Post()
  async createPayment(
    @Body() body: {
      planId: string;
      userId: string;
      amount: number;
      fee: number;
      netAmount: number;
      currency: string;
      chargeMode: ChargeMode;
    },
  ): Promise<Payment> {
    return this.paymentService.createPayment(
      body.userId,
      body.planId,
      body.amount,
      body.fee,
      body.netAmount,
      body.currency,
      body.chargeMode,
    );
  }

  @Get('pending')
  async getPendingPayments(): Promise<Payment[]> {
    return this.paymentService.getPendingPayments();
  }

  @Get('user/:userId')
  async getUserPayments(@Param('userId') userId: string): Promise<Payment[]> {
    return this.paymentService.getUserPayments(userId);
  }

  @Post('verify/:paymentId')
  async verifyPayment(@Param('paymentId') paymentId: string): Promise<Payment> {
    return this.paymentService.verifyPaymentByReference(
      // We need to find by id or reference - let's use findBySasPayId
      // For now, let's find by the parameter which could be either
      paymentId
    );
  }
}