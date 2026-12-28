import { Module } from '@nestjs/common';
import { AuthMetaController } from './auth-meta.controller.js';

@Module({
  controllers: [AuthMetaController],
})
export class AuthMetaModule {}
