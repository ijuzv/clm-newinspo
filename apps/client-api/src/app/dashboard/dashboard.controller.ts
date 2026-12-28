import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { PermissionsGuard } from '../common/permissions.guard.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import type {
  DashboardOverviewDto,
  DashboardSummaryDto,
} from './dashboard.dto.js';
import { DashboardService } from './dashboard.service.js';

/**
 * Dashboard aggregate endpoints.
 *
 * Global API prefix is `api`, so routes are under `/api/dashboard`.
 */
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  /**
   * Overview KPIs, charts, and recent lists.
   *
   * @route GET `/api/dashboard/overview?days=30`
   */
  @Get('overview')
  getOverview(
    @Session() session: UserSession,
    @Query('days') days?: string,
  ): Promise<DashboardOverviewDto> {
    return this.dashboard.getOverview(session, days);
  }

  /**
   * Permission-gated widget counts (lifecycle / repository / RFP / proposals).
   *
   * @route GET `/api/dashboard/summary`
   */
  @Get('summary')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.VIEW_DASHBOARD_PAGE)
  getSummary(@Session() session: UserSession): Promise<DashboardSummaryDto> {
    return this.dashboard.getSummary(session);
  }
}
