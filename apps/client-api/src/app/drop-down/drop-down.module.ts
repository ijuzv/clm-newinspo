import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { DropDownController } from './drop-down.controller.js';
import { DropDownService } from './drop-down.service.js';

@Module({
  controllers: [DropDownController],
  providers: [DropDownService, PrismaService],
})
export class DropDownModule {}
