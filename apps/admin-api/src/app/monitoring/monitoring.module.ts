import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { CloudWatchService } from './cloudwatch.service.js';
import { MonitoringController } from './monitoring.controller.js';
import { MonitoringService } from './monitoring.service.js';

@Module({
  imports: [InfrastructureModule],
  controllers: [MonitoringController],
  providers: [CloudWatchService, MonitoringService],
  exports: [CloudWatchService, MonitoringService],
})
export class MonitoringModule {}
