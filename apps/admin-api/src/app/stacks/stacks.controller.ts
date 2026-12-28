import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { StacksService } from './stacks.service.js';

@Controller('stacks')
export class StacksController {
  constructor(private readonly stacks: StacksService) {}

  @Get()
  findAll(@Query('client') clientSlug?: string) {
    return this.stacks.findAll(clientSlug);
  }

  @Post()
  create(
    @Body()
    body: {
      clientSlug: string;
      applicationSlug: string;
      stage: string;
      stackName: string;
      apiUrl?: string;
      webUrl?: string;
      region?: string;
      status?: string;
    },
  ) {
    return this.stacks.create(body);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body()
    body: Partial<{
      stackName: string;
      apiUrl: string;
      webUrl: string;
      region: string;
      status: string;
    }>,
  ) {
    return this.stacks.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.stacks.remove(id);
  }
}
