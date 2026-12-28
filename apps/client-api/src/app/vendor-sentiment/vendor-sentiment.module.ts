import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { GeminiModule } from '../gemini/gemini.module.js';
import { VendorSentimentController } from './vendor-sentiment.controller.js';
import { VendorSentimentService } from './vendor-sentiment.service.js';

@Module({
  imports: [GeminiModule],
  controllers: [VendorSentimentController],
  providers: [VendorSentimentService, PrismaService],
})
export class VendorSentimentModule {}
