import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { TestClientController } from './test-client.controller.js';
import { TestClientService } from './test-client.service.js';

@Module({
  controllers: [TestClientController],
  providers: [TestClientService, PrismaService],
})
export class TestClientModule {}
