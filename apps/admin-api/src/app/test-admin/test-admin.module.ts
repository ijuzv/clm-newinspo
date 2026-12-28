import { Module } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { TestAdminController } from './test-admin.controller.js';
import { TestAdminService } from './test-admin.service.js';

@Module({
  controllers: [TestAdminController],
  providers: [TestAdminService, AdminPrismaService],
})
export class TestAdminModule {}
