import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Put,
  Query,
} from '@nestjs/common';
import { FeatureFlagsService } from './feature-flags.service.js';

@Controller('feature-flags')
export class FeatureFlagsController {
  constructor(private readonly flags: FeatureFlagsService) {}

  @Get()
  findAll(
    @Query('client') clientSlug: string,
    @Query('application') applicationSlug: string,
  ) {
    return this.flags.findAll(clientSlug, applicationSlug);
  }

  @Put(':key')
  upsert(
    @Param('key') key: string,
    @Query('client') clientSlug: string,
    @Query('application') applicationSlug: string,
    @Body() body: { value?: unknown; enabled?: boolean },
  ) {
    return this.flags.upsert(
      clientSlug,
      applicationSlug,
      key,
      body.value ?? {},
      body.enabled ?? true,
    );
  }

  @Delete(':key')
  remove(
    @Param('key') key: string,
    @Query('client') clientSlug: string,
    @Query('application') applicationSlug: string,
  ) {
    return this.flags.remove(clientSlug, applicationSlug, key);
  }
}
