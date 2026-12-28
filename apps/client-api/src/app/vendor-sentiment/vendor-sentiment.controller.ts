import { Controller, Get, Post } from '@nestjs/common';
import { VendorSentimentService } from './vendor-sentiment.service.js';

@Controller('vendor-sentiment')
export class VendorSentimentController {
  constructor(private readonly sentiment: VendorSentimentService) {}

  @Get('dashboard')
  getDashboard() {
    return this.sentiment.getDashboard();
  }

  /** Explicit analysis action: Gemini when configured. */
  @Post('analyze')
  async analyze() {
    return this.sentiment.regenerateWithGemini();
  }
}
