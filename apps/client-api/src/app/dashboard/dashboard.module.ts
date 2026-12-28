import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';

@Module({
  controllers: [DashboardController],
  providers: [PrismaService, DashboardService],
})
export class DashboardModule {}
