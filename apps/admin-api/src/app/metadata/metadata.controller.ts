import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Put,
  Query,
} from '@nestjs/common';
import { MetadataService } from './metadata.service.js';

@Controller('metadata')
export class MetadataController {
  constructor(private readonly metadata: MetadataService) {}

  @Get()
  findAll(
    @Query('client') clientSlug: string,
    @Query('application') applicationSlug: string,
  ) {
    return this.metadata.findAll(clientSlug, applicationSlug);
  }

  @Put(':key')
  upsert(
    @Param('key') key: string,
    @Query('client') clientSlug: string,
    @Query('application') applicationSlug: string,
    @Body() body: { value?: unknown },
  ) {
    return this.metadata.upsert(
      clientSlug,
      applicationSlug,
      key,
      body.value ?? {},
    );
  }

  @Delete(':key')
  remove(
    @Param('key') key: string,
    @Query('client') clientSlug: string,
    @Query('application') applicationSlug: string,
  ) {
    return this.metadata.remove(clientSlug, applicationSlug, key);
  }
}
