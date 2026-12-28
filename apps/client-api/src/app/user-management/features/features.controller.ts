import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PrismaService } from '@clm/client-database';
import { PermissionsGuard } from '../../common/permissions.guard.js';
import { PERMISSIONS } from '../../common/permissions.constants.js';
import { RequirePermission } from '../../common/require-permission.decorator.js';
import { resolveActorProfileId } from '../common/actor.js';
import { FeaturesService } from './features.service.js';
import type {
  CreateFeatureDto,
  FeatureListRequestDto,
  UpdateFeatureDto,
} from './dto/feature-dto.js';

@Controller('user-management/features')
@UseGuards(PermissionsGuard)
export class FeaturesController {
  constructor(
    private readonly features: FeaturesService,
    private readonly db: PrismaService,
  ) {}

  @Get()
  @RequirePermission(PERMISSIONS.VIEW_FEATURE_TAB)
  findAll(@Query() query: FeatureListRequestDto) {
    return this.features.findAll(query);
  }

  @Post()
  @RequirePermission(PERMISSIONS.VIEW_FEATURE_TAB)
  async create(
    @Body() body: CreateFeatureDto,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.features.create(body, actorId);
  }

  @Patch(':id')
  @RequirePermission(PERMISSIONS.VIEW_FEATURE_TAB)
  async update(
    @Param('id') id: string,
    @Body() body: UpdateFeatureDto,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.features.update(id, body, actorId);
  }
}
