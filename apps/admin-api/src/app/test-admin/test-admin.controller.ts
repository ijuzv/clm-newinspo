import { Controller, Get } from '@nestjs/common';
import { TestAdminService } from './test-admin.service.js';

@Controller('test-admin')
export class TestAdminController {
  constructor(private readonly testAdmin: TestAdminService) {}

  @Get()
  findAll() {
    return this.testAdmin.findAll();
  }
}
