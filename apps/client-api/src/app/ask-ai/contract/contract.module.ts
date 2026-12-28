import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { PermissionsModule } from '../../common/permissions.module.js';
import { ContractsAskAiController } from './data/contracts-ask-ai.controller.js';
import { ContractsAskAiService } from './data/contracts-ask-ai.service.js';

@Module({
  imports: [PermissionsModule],
  controllers: [ContractsAskAiController],
  providers: [ContractsAskAiService, PrismaService],
  exports: [ContractsAskAiService],
})
export class AskAiContractModule {}
