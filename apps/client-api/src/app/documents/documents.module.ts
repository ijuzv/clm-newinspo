import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { DocumentProcessingQueue } from './document-processing.queue.js';

@Module({
  providers: [PrismaService, DocumentProcessingQueue],
  exports: [DocumentProcessingQueue],
})
export class DocumentsModule {}
