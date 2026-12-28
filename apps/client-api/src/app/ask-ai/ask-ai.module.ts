/**
 * Ask AI root. Chat, history, and feedback are the HTTP door.
 * Proposal, RFP, contract, and vendor each own their own answers.
 */

import { Module } from '@nestjs/common';
import { AskAiChatModule } from './chat/chat.module.js';
import { AskAiContractModule } from './contract/contract.module.js';
import { AskAiFeedbackModule } from './feedback/feedback.module.js';
import { AskAiHistoryModule } from './history/history.module.js';
import { AskAiProposalModule } from './proposal/proposal.module.js';
import { AskAiRfpModule } from './rfp/rfp.module.js';
import { AskAiVendorModule } from './vendor/vendor.module.js';

@Module({
  imports: [
    AskAiProposalModule,
    AskAiRfpModule,
    AskAiContractModule,
    AskAiVendorModule,
    AskAiChatModule,
    AskAiHistoryModule,
    AskAiFeedbackModule,
  ],
  exports: [AskAiProposalModule, AskAiRfpModule, AskAiContractModule, AskAiVendorModule],
})
export class AskAiModule {}
