import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { WorkflowSetupsController } from './workflow-setups.controller.js';
import { WorkflowSetupsService } from './workflow-setups.service.js';

@Module({
  controllers: [WorkflowSetupsController],
  providers: [WorkflowSetupsService, PrismaService],
})
export class WorkflowSetupsModule {}
