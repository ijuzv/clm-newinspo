import { Controller, Get } from '@nestjs/common';
import { TestClientService } from './test-client.service.js';

@Controller('test-client')
export class TestClientController {
  constructor(private readonly testClient: TestClientService) {}

  @Get()
  findAll() {
    return this.testClient.findAll();
  }
}
