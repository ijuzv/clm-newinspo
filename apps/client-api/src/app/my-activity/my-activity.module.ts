import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { MyActivityController } from './my-activity.controller.js';
import { MyActivityService } from './my-activity.service.js';

@Module({
  controllers: [MyActivityController],
  providers: [PrismaService, MyActivityService],
})
export class MyActivityModule {}
