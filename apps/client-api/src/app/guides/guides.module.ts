import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { GuidesController } from './guides.controller.js';
import { GuidesService } from './guides.service.js';

@Module({
  controllers: [GuidesController],
  providers: [GuidesService, PrismaService],
})
export class GuidesModule {}
