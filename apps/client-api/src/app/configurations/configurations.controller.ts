import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Delete,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PermissionsGuard } from '../common/permissions.guard.js';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import { ApiError } from '../user-management/common/api-error.js';
import { ConfigurationsService } from './configurations.service.js';
import { RfpCategoriesService } from './rfp-categories.service.js';
import type { ListQuery } from '../user-management/common/list-query.js';
import type {
  UpdateCronJobDto,
  UpdateModulePrefixDto,
  UpdatePlatformSettingsDto,
  UpdateScheduledTriggerDto,
} from './configurations.types.js';

/**
 * Tenant configurations backed by admin.platformSettings / cronJobs /
 * modulePrefixSettings / scheduledTriggers.
 */
@Controller('configurations')
@UseGuards(PermissionsGuard)
export class ConfigurationsController {
  constructor(
    private readonly configurations: ConfigurationsService,
    private readonly rfpCategories: RfpCategoriesService,
  ) {}

  @Get('categories')
  @RequirePermission(PERMISSIONS.VIEW_CONFIGURATIONS_PAGE)
  listCategories(@Query() query: ListQuery) {
    return this.rfpCategories.list(query);
  }

  @Post('categories')
  @RequirePermission(PERMISSIONS.EDIT_CONFIGURATIONS_PAGE)
  createCategory(
    @Session() session: UserSession,
    @Body() body: { name?: unknown },
  ) {
    return this.rfpCategories.create(session, body ?? {});
  }

  @Get('platform')
  @RequirePermission(PERMISSIONS.VIEW_CONFIGURATIONS_PAGE)
  getPlatform() {
    return this.configurations.getPlatform();
  }

  @Put('platform')
  @RequirePermission(PERMISSIONS.EDIT_CONFIGURATIONS_PAGE)
  updatePlatform(
    @Session() session: UserSession,
    @Body() body: UpdatePlatformSettingsDto,
  ) {
    return this.configurations.updatePlatform(session, body ?? {});
  }

  @Get('cron-jobs')
  @RequirePermission(PERMISSIONS.VIEW_CONFIGURATIONS_PAGE)
  listCronJobs() {
    return this.configurations.listCronJobs();
  }

  @Put('cron-jobs/:id')
  @RequirePermission(PERMISSIONS.EDIT_CONFIGURATIONS_PAGE)
  updateCronJob(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() body: UpdateCronJobDto,
  ) {
    return this.configurations.updateCronJob(session, id, body ?? {});
  }

  @Get('module-prefixes')
  @RequirePermission(PERMISSIONS.VIEW_CONFIGURATIONS_PAGE)
  listModulePrefixes() {
    return this.configurations.listModulePrefixes();
  }

  @Put('module-prefixes')
  @RequirePermission(PERMISSIONS.EDIT_CONFIGURATIONS_PAGE)
  updateModulePrefixes(
    @Session() session: UserSession,
    @Body() body: { items?: UpdateModulePrefixDto[] },
  ) {
    return this.configurations.updateModulePrefixes(session, body?.items ?? []);
  }

  @Get('triggers')
  @RequirePermission(PERMISSIONS.VIEW_CONFIGURATIONS_PAGE)
  listTriggers() {
    return this.configurations.listTriggers();
  }

  @Post('triggers')
  @HttpCode(405)
  @RequirePermission(PERMISSIONS.EDIT_CONFIGURATIONS_PAGE)
  createTrigger(): never {
    throw new ApiError(
      'FORBIDDEN',
      'Creating triggers is not allowed. Edit offset days on existing triggers only.',
    );
  }

  @Put('triggers/:id')
  @RequirePermission(PERMISSIONS.EDIT_CONFIGURATIONS_PAGE)
  updateTrigger(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() body: UpdateScheduledTriggerDto,
  ) {
    return this.configurations.updateTrigger(session, id, body ?? {});
  }

  @Delete('triggers/:id')
  @HttpCode(405)
  @RequirePermission(PERMISSIONS.EDIT_CONFIGURATIONS_PAGE)
  deleteTrigger(): never {
    throw new ApiError('FORBIDDEN', 'Deleting triggers is not allowed.');
  }
}
