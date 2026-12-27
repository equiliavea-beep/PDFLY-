import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { Prisma } from "@prisma/client";
import { templateSchema, type TemplateInput } from "@pdfly/shared";
import { ActivityService } from "../activity/activity.module";
import { AuthUser, CurrentUser } from "../common/auth-user";
import { ZodValidationPipe } from "../common/zod.pipe";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class TemplatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
  ) {}

  list(userId: string, toolId?: string, limit = 50) {
    return this.prisma.template.findMany({
      where: { userId, ...(toolId ? { toolId } : {}) },
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(limit, 1), 100),
    });
  }

  async create(userId: string, input: TemplateInput) {
    const count = await this.prisma.template.count({ where: { userId } });
    if (count >= 200) throw new BadRequestException({ message: "Limite de 200 modèles enregistrés atteinte.", code: "TEMPLATE_LIMIT" });
    const template = await this.prisma.template.create({
      data: {
        userId,
        name: input.name,
        toolId: input.toolId,
        settings: input.settings as unknown as Prisma.InputJsonValue,
      },
    });
    await this.activity.log({ userId, action: "template.created", toolId: input.toolId, details: { templateId: template.id, name: input.name } });
    return template;
  }

  async update(userId: string, id: string, input: TemplateInput) {
    const existing = await this.prisma.template.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException({ message: "Modèle introuvable.", code: "TEMPLATE_NOT_FOUND" });
    const template = await this.prisma.template.update({
      where: { id },
      data: { name: input.name, settings: input.settings as unknown as Prisma.InputJsonValue },
    });
    await this.activity.log({ userId, action: "template.updated", toolId: template.toolId, details: { templateId: id, name: input.name } });
    return template;
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.template.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException({ message: "Modèle introuvable.", code: "TEMPLATE_NOT_FOUND" });
    await this.prisma.template.delete({ where: { id } });
    await this.activity.log({ userId, action: "template.deleted", toolId: existing.toolId, details: { templateId: id, name: existing.name } });
    return { success: true };
  }
}

@ApiTags("templates")
@ApiBearerAuth()
@Controller("templates")
export class TemplatesController {
  constructor(private readonly templates: TemplatesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query("toolId") toolId?: string, @Query("limit") limit?: string) {
    const parsed = Number(limit);
    return this.templates.list(user.id, toolId, Number.isFinite(parsed) ? parsed : 50);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(templateSchema)) body: TemplateInput) {
    return this.templates.create(user.id, body);
  }

  @Patch(":id")
  update(
    @CurrentUser() user: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(templateSchema)) body: TemplateInput,
  ) {
    return this.templates.update(user.id, id, body);
  }

  @Delete(":id")
  remove(@CurrentUser() user: AuthUser, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.templates.remove(user.id, id);
  }
}

@Module({
  controllers: [TemplatesController],
  providers: [TemplatesService],
  exports: [TemplatesService],
})
export class TemplatesModule {}
