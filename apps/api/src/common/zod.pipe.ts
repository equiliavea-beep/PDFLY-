import { BadRequestException, PipeTransform } from "@nestjs/common";
import type { ZodType, ZodTypeDef } from "zod";

/** Valide et transforme le corps de requête avec un schéma Zod partagé. */
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T, ZodTypeDef, unknown>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new BadRequestException({
        message: "Données invalides.",
        code: "VALIDATION_ERROR",
        errors: result.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }
    return result.data;
  }
}
