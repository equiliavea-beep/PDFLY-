import { Module } from "@nestjs/common";
import { DocumentsController } from "./documents.controller";
import { DocumentsService } from "./documents.service";
import { QueueService } from "./queue.service";

@Module({
  controllers: [DocumentsController],
  providers: [DocumentsService, QueueService],
  exports: [DocumentsService, QueueService],
})
export class DocumentsModule {}
