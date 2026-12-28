import { Controller, Get, UseGuards } from '@nestjs/common';
import { PermissionsGuard } from '../common/permissions.guard.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { DashboardService } from './dashboard.service.js';

@Controller('dashboard')
@UseGuards(PermissionsGuard)
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  @RequirePermission(PERMISSIONS.VIEW_DASHBOARD)
  getSummary() {
    return this.dashboard.getSummary();
  }
}
