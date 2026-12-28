import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { MonitoringService } from './monitoring.service.js';
import { PermissionsGuard } from '../common/permissions.guard.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import { PERMISSIONS } from '../common/permissions.constants.js';

@Controller('admin/tenants/:slug/monitoring')
@UseGuards(PermissionsGuard)
export class MonitoringController {
  constructor(private readonly monitoring: MonitoringService) {}

  @Get('summary')
  @RequirePermission(PERMISSIONS.VIEW_TENANTS)
  getSummary(
    @Param('slug') slug: string,
    @Query('stage') stage?: string,
  ) {
    return this.monitoring.getSummary(slug, stage);
  }

  @Get('metrics')
  @RequirePermission(PERMISSIONS.VIEW_TENANTS)
  getMetrics(
    @Param('slug') slug: string,
    @Query('range') range?: string,
    @Query('period') period?: string,
    @Query('stage') stage?: string,
  ) {
    return this.monitoring.getMetrics(
      slug,
      range,
      period ? parseInt(period, 10) : undefined,
      stage,
    );
  }

  @Get('alarms')
  @RequirePermission(PERMISSIONS.VIEW_TENANTS)
  getAlarms(
    @Param('slug') slug: string,
    @Query('stage') stage?: string,
  ) {
    return this.monitoring.getAlarms(slug, stage);
  }

  @Get('logs')
  @RequirePermission(PERMISSIONS.VIEW_TENANTS)
  getLogs(
    @Param('slug') slug: string,
    @Query('stage') stage?: string,
    @Query('component') component?: string,
    @Query('limit') limit?: string,
    @Query('filter') filter?: string,
  ) {
    return this.monitoring.getLogs(slug, {
      stage,
      component,
      limit: limit ? parseInt(limit, 10) : 50,
      filterPattern: filter,
    });
  }
}
