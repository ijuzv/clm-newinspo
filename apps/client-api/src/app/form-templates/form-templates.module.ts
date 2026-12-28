import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { FormTemplatesController } from './form-templates.controller.js';
import { FormTemplatesService } from './form-templates.service.js';

@Module({
  controllers: [FormTemplatesController],
  providers: [FormTemplatesService, PrismaService],
})
export class FormTemplatesModule {}
