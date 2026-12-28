import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { PermissionsModule } from '../../common/permissions.module.js';
import { RfpsAskAiController } from './data/rfps-ask-ai.controller.js';
import { RfpsAskAiService } from './data/rfps-ask-ai.service.js';

@Module({
  imports: [PermissionsModule],
  controllers: [RfpsAskAiController],
  providers: [RfpsAskAiService, PrismaService],
  exports: [RfpsAskAiService],
})
export class AskAiRfpModule {}
