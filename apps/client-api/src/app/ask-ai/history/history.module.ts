import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { AskAiFeedbackModule } from '../feedback/feedback.module.js';
import { AskAiHistoryController } from './history.controller.js';
import { AskAiHistoryService } from './history.service.js';

@Module({
  imports: [AskAiFeedbackModule],
  controllers: [AskAiHistoryController],
  providers: [AskAiHistoryService, PrismaService],
})
export class AskAiHistoryModule {}
