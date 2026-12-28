import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { Controller, Get } from '@nestjs/common';
import { ConfigService } from './config.service.js';

@Controller('config')
export class ConfigController {
  constructor(private readonly config: ConfigService) {}

  @Get()
  @AllowAnonymous()
  async getConfig() {
    return this.config.getClientConfig();
  }
}
