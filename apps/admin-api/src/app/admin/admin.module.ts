import { Module } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { AdminController } from './admin.controller.js';
import { AdminCatalogService } from './admin.service.js';

@Module({
  controllers: [AdminController],
  providers: [AdminCatalogService, AdminPrismaService],
  exports: [AdminCatalogService],
})
export class AdminModule {}
