import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { VendorsModule } from '../../vendors/vendors.module.js';
import { VendorsAskAiService } from './data/vendors-ask-ai.service.js';

@Module({
  imports: [VendorsModule],
  providers: [VendorsAskAiService, PrismaService],
  exports: [VendorsAskAiService],
})
export class AskAiVendorModule {}
