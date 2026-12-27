import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  RawBodyRequest,
  Req,
} from "@nestjs/common";
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { checkoutSchema, type CheckoutInput } from "@pdfly/shared";
import { AuthUser, CurrentUser, Public } from "../common/auth-user";
import { ZodValidationPipe } from "../common/zod.pipe";
import { PaymentsService } from "./payments.service";

@ApiTags("payments")
@Controller("payments")
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Public()
  @Get("catalog")
  catalog() {
    return this.payments.catalog();
  }

  /**
   * Webhook SasPay. Le corps brut est indispensable à la vérification de signature :
   * Nest est démarré avec `rawBody: true`.
   */
  @Public()
  @Post("webhook/saspay")
  @HttpCode(200)
  @ApiExcludeEndpoint()
  webhook(@Req() req: RawBodyRequest<Request>, @Headers() headers: Record<string, string | string[] | undefined>) {
    const rawBody = req.rawBody ? req.rawBody.toString("utf8") : "";
    return this.payments.handleWebhook(headers, rawBody);
  }

  @ApiBearerAuth()
  @Post("checkout")
  checkout(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(checkoutSchema)) body: CheckoutInput,
  ) {
    return this.payments.createCheckout(user, body);
  }

  @ApiBearerAuth()
  @Get("mine")
  mine(@CurrentUser() user: AuthUser) {
    return this.payments.listMine(user.id);
  }

  @ApiBearerAuth()
  @Get(":id/status")
  status(@CurrentUser() user: AuthUser, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.payments.getStatus(user, id);
  }
}
