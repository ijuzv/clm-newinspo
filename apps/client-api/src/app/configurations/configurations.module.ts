import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { ConfigurationsController } from './configurations.controller.js';
import { ConfigurationsService } from './configurations.service.js';
import { RfpCategoriesService } from './rfp-categories.service.js';

@Module({
  controllers: [ConfigurationsController],
  providers: [PrismaService, ConfigurationsService, RfpCategoriesService],
})
export class ConfigurationsModule {}
