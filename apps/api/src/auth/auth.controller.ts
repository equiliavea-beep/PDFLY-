import { Body, Controller, Get, HttpCode, Post, Req, Res } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { Request, Response } from "express";
import {
  forgotPasswordSchema,
  googleAuthSchema,
  loginSchema,
  registerSchema,
  resendOtpSchema,
  resetPasswordSchema,
  verifyOtpSchema,
  type PublicUser,
} from "@pdfly/shared";
import { AllowUnverified, AuthUser, CurrentUser, Public } from "../common/auth-user";
import { ZodValidationPipe } from "../common/zod.pipe";
import { AuthService } from "./auth.service";

const REFRESH_COOKIE = "pdfly_refresh";
const REFRESH_COOKIE_PATH = "/api/v1/auth";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  private setRefreshCookie(res: Response, token: string): void {
    const days = Number(this.config.get("REFRESH_TOKEN_TTL_DAYS") ?? 30);
    res.cookie(REFRESH_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: this.config.get<string>("NODE_ENV") === "production",
      path: REFRESH_COOKIE_PATH,
      maxAge: days * 86_400_000,
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE, {
      httpOnly: true,
      sameSite: "lax",
      secure: this.config.get<string>("NODE_ENV") === "production",
      path: REFRESH_COOKIE_PATH,
    });
  }

  private refreshFromRequest(req: Request & { cookies?: Record<string, string> }): string | undefined {
    return req.cookies?.[REFRESH_COOKIE];
  }

  @Public()
  @Get("providers")
  providers() {
    return { googleEnabled: this.auth.googleEnabled() };
  }

  @Public()
  @Post("register")
  register(@Body(new ZodValidationPipe(registerSchema)) body: { email: string; password: string; fullName: string }) {
    return this.auth.register(body);
  }

  @Public()
  @Post("resend-otp")
  @HttpCode(200)
  resendOtp(@Body(new ZodValidationPipe(resendOtpSchema)) body: { email: string }) {
    return this.auth.resendOtp(body.email);
  }

  @Public()
  @Post("verify-otp")
  @HttpCode(200)
  async verifyOtp(
    @Body(new ZodValidationPipe(verifyOtpSchema)) body: { email: string; code: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const tokens = await this.auth.verifyOtp(body.email, body.code);
    this.setRefreshCookie(res, tokens.refreshToken);
    return { accessToken: tokens.accessToken, user: tokens.user };
  }

  @Public()
  @Post("login")
  @HttpCode(200)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: { email: string; password: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const tokens = await this.auth.login(body.email, body.password);
    this.setRefreshCookie(res, tokens.refreshToken);
    return { accessToken: tokens.accessToken, user: tokens.user };
  }

  @Public()
  @Post("google")
  @HttpCode(200)
  async google(
    @Body(new ZodValidationPipe(googleAuthSchema)) body: { credential: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const tokens = await this.auth.googleLogin(body.credential);
    this.setRefreshCookie(res, tokens.refreshToken);
    return { accessToken: tokens.accessToken, user: tokens.user };
  }

  @Public()
  @Post("refresh")
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const tokens = await this.auth.refresh(this.refreshFromRequest(req));
    this.setRefreshCookie(res, tokens.refreshToken);
    return { accessToken: tokens.accessToken, user: tokens.user };
  }

  @Public()
  @Post("logout")
  @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(this.refreshFromRequest(req));
    this.clearRefreshCookie(res);
    return { success: true };
  }

  @Public()
  @Post("forgot-password")
  @HttpCode(200)
  forgotPassword(@Body(new ZodValidationPipe(forgotPasswordSchema)) body: { email: string }) {
    return this.auth.forgotPassword(body.email);
  }

  @Public()
  @Post("reset-password")
  @HttpCode(200)
  resetPassword(@Body(new ZodValidationPipe(resetPasswordSchema)) body: { token: string; password: string }) {
    return this.auth.resetPassword(body.token, body.password);
  }

  @AllowUnverified()
  @ApiBearerAuth()
  @Get("me")
  me(@CurrentUser() user: AuthUser): Promise<{ user: PublicUser; entitlements: unknown }> {
    return this.auth.me(user.id);
  }
}
