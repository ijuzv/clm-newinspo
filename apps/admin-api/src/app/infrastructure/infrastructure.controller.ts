import { Body, Controller, Get, Param, Put, Query, UseGuards } from '@nestjs/common';
import {
  InfrastructureRegistryService,
  TenantInfrastructureConfig,
} from './infrastructure-registry.service.js';
import { PermissionsGuard } from '../common/permissions.guard.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import { PERMISSIONS } from '../common/permissions.constants.js';

@Controller('admin/tenants/:slug/infrastructure')
@UseGuards(PermissionsGuard)
export class InfrastructureController {
  constructor(private readonly infra: InfrastructureRegistryService) {}

  @Get()
  @RequirePermission(PERMISSIONS.VIEW_TENANTS)
  getInfrastructure(
    @Param('slug') slug: string,
    @Query('stage') stage?: string,
  ) {
    return this.infra.getTenantInfrastructure(slug, stage ?? 'dev');
  }

  @Put()
  @RequirePermission(PERMISSIONS.EDIT_TENANT)
  updateInfrastructure(
    @Param('slug') slug: string,
    @Body() data: Partial<TenantInfrastructureConfig>,
    @Query('stage') stage?: string,
  ) {
    return this.infra.upsertTenantInfrastructure(slug, data, stage ?? 'dev');
  }
}
