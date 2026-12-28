import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { PermissionsModule } from '../common/permissions.module.js';
import { DocumentCategoriesController } from './document-categories.controller.js';
import { DocumentCategoriesService } from './document-categories.service.js';

@Module({
  imports: [PermissionsModule],
  controllers: [DocumentCategoriesController],
  providers: [PrismaService, DocumentCategoriesService],
  exports: [DocumentCategoriesService],
})
export class DocumentCategoriesModule {}
