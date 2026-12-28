import { Module } from '@nestjs/common';
import { WorkflowInstantiationService } from './workflow-instantiation.service.js';

@Module({
  providers: [WorkflowInstantiationService],
  exports: [WorkflowInstantiationService],
})
export class WorkflowEngineModule {}
