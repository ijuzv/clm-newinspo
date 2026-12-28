import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { PermissionsModule } from '../common/permissions.module.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';

@Module({
  imports: [PermissionsModule],
  controllers: [AdminController],
  providers: [PrismaService, AdminService],
})
export class AdminModule {}
