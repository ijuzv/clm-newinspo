import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { AskAiFeedbackController } from './feedback.controller.js';
import { AskAiFeedbackService } from './feedback.service.js';

@Module({
  controllers: [AskAiFeedbackController],
  providers: [AskAiFeedbackService, PrismaService],
  exports: [AskAiFeedbackService],
})
export class AskAiFeedbackModule {}
