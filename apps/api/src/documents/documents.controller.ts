import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  createJobSchema,
  uploadUrlSchema,
  type CreateJobInput,
  type UploadUrlInput,
} from "@pdfly/shared";
import { AuthUser, CurrentUser } from "../common/auth-user";
import { ZodValidationPipe } from "../common/zod.pipe";
import { DocumentsService } from "./documents.service";

function toInt(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

@ApiTags("documents")
@ApiBearerAuth()
@Controller("documents")
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Post("upload-url")
  createUploadUrl(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(uploadUrlSchema)) body: UploadUrlInput,
  ) {
    return this.documents.createUploadUrl(user, body);
  }

  @Post("jobs")
  createJob(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(createJobSchema)) body: CreateJobInput,
  ) {
    return this.documents.createJob(user, body);
  }

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
    @Query("status") status?: string,
    @Query("toolId") toolId?: string,
    @Query("q") q?: string,
  ) {
    return this.documents.list(user.id, {
      limit: toInt(limit, 20),
      offset: toInt(offset, 0),
      status,
      toolId,
      q,
    });
  }

  @Get(":id")
  get(@CurrentUser() user: AuthUser, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.documents.get(user, id);
  }

  @Get(":id/download")
  download(@CurrentUser() user: AuthUser, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.documents.getDownloadUrl(user, id);
  }

  @Delete(":id")
  remove(@CurrentUser() user: AuthUser, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.documents.remove(user, id);
  }
}
