import { Module } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { PrismaService } from '@clm/client-database';
import { ConfigController } from './config.controller.js';
import { ConfigService } from './config.service.js';

@Module({
  controllers: [ConfigController],
  providers: [ConfigService, AdminPrismaService, PrismaService],
})
export class ConfigModule {}
