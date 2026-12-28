import { Module } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';

@Module({
  controllers: [DashboardController],
  providers: [DashboardService, AdminPrismaService],
})
export class DashboardModule {}
