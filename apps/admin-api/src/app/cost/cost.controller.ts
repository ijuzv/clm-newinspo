import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CostService } from './cost.service.js';
import { CostSyncService } from './cost-sync.service.js';

@Controller('admin')
export class CostController {
  constructor(
    private readonly cost: CostService,
    private readonly costSync: CostSyncService,
  ) {}

  @Get('tenants/:slug/costs/summary')
  getSummary(@Param('slug') slug: string) {
    return this.cost.getCostSummary(slug);
  }

  @Get('tenants/:slug/costs/trend')
  getTrend(
    @Param('slug') slug: string,
    @Query('months') months?: string,
  ) {
    return this.cost.getCostTrend(
      slug,
      months ? parseInt(months, 10) : undefined,
    );
  }

  @Get('tenants/:slug/costs/services')
  getServices(
    @Param('slug') slug: string,
    @Query('month') month?: string,
  ) {
    return this.cost.getCostByService(slug, month);
  }

  @Post('costs/sync')
  triggerSync(@Query('daysBack') daysBack?: string) {
    return this.costSync.syncRecentCosts(
      daysBack ? parseInt(daysBack, 10) : undefined,
    );
  }
}
