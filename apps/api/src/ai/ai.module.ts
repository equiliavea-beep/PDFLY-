import { Body, Controller, Get, Module, Post } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { AI_FEATURE_LIST, aiRunSchema, type AiRunInput } from "@pdfly/shared";
import { AuthUser, CurrentUser } from "../common/auth-user";
import { ZodValidationPipe } from "../common/zod.pipe";
import { AiService } from "./ai.service";

@ApiTags("ai")
@ApiBearerAuth()
@Controller("ai")
export class AiController {
  constructor(
    private readonly ai: AiService,
    private readonly config: ConfigService,
  ) {}

  @Get("features")
  features() {
    return {
      features: AI_FEATURE_LIST,
      configured: Boolean(this.config.get<string>("AI_API_KEY")),
    };
  }

  @Post("run")
  run(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(aiRunSchema)) body: AiRunInput) {
    return this.ai.run(user, body);
  }
}

@Module({
  controllers: [AiController],
  providers: [AiService],
})
export class AiModule {}
