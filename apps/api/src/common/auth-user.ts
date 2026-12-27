import { createParamDecorator, ExecutionContext, SetMetadata } from "@nestjs/common";
import type { Role } from "@pdfly/shared";

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  emailVerified: boolean;
}

export const IS_PUBLIC_KEY = "pdfly:isPublic";
export const ADMIN_ONLY_KEY = "pdfly:adminOnly";
export const ALLOW_UNVERIFIED_KEY = "pdfly:allowUnverified";

/** Route accessible sans jeton d'accès. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Route réservée aux administrateurs (contrôle serveur obligatoire). */
export const AdminOnly = () => SetMetadata(ADMIN_ONLY_KEY, true);

/** Autorise un compte non vérifié (ex. /auth/me juste après inscription). */
export const AllowUnverified = () => SetMetadata(ALLOW_UNVERIFIED_KEY, true);

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  const request = ctx.switchToHttp().getRequest<{ user: AuthUser }>();
  return request.user;
});
