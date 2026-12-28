import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { AskAiContractModule } from '../contract/contract.module.js';
import { AskAiProposalModule } from '../proposal/proposal.module.js';
import { AskAiRfpModule } from '../rfp/rfp.module.js';
import { AskAiVendorModule } from '../vendor/vendor.module.js';
import { AskAiChatController } from './chat.controller.js';
import { AskAiChatService } from './chat.service.js';

@Module({
  imports: [AskAiContractModule, AskAiRfpModule, AskAiProposalModule, AskAiVendorModule],
  controllers: [AskAiChatController],
  providers: [AskAiChatService, PrismaService],
})
export class AskAiChatModule {}
