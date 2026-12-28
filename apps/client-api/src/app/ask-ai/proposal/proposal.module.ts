import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { PermissionsModule } from '../../common/permissions.module.js';
import { ProposalsAskAiController } from './data/proposals-ask-ai.controller.js';
import { ProposalsAskAiService } from './data/proposals-ask-ai.service.js';

@Module({
  imports: [PermissionsModule],
  controllers: [ProposalsAskAiController],
  providers: [ProposalsAskAiService, PrismaService],
  exports: [ProposalsAskAiService],
})
export class AskAiProposalModule {}
