import { Injectable } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { ClientsService } from '../clients/clients.service.js';

export interface TenantCostSummary {
  tenantSlug: string;
  currentMonth: {
    period: string;
    cost: number;
    currency: string;
  };
  previousMonth: {
    period: string;
    cost: number;
  };
  changePercentage: number;
  lastUpdatedAt: string;
}

export interface TenantCostTrendItem {
  period: string; // YYYY-MM or YYYY-MM-DD
  cost: number;
}

export interface TenantServiceCostItem {
  service: string;
  cost: number;
  percentage: number;
}

@Injectable()
export class CostService {
  constructor(
    private readonly db: AdminPrismaService,
    private readonly clients: ClientsService,
  ) {}

  async getCostSummary(tenantSlug: string): Promise<TenantCostSummary> {
    await this.clients.findBySlugOrThrow(tenantSlug);

    const now = new Date();
    const currentMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const previousMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const currentMonthStr = currentMonthStart.toISOString().substring(0, 7);
    const prevMonthStr = previousMonthStart.toISOString().substring(0, 7);

    const [currentCosts, previousCosts, latestRecord] = await Promise.all([
      this.db.tenantAwsCostDaily.findMany({
        where: {
          tenantSlug,
          usageDate: { gte: currentMonthStart },
        },
      }),
      this.db.tenantAwsCostDaily.findMany({
        where: {
          tenantSlug,
          usageDate: {
            gte: previousMonthStart,
            lt: currentMonthStart,
          },
        },
      }),
      this.db.tenantAwsCostDaily.findFirst({
        where: { tenantSlug },
        orderBy: { syncedAt: 'desc' },
      }),
    ]);

    const currentTotal = currentCosts.reduce(
      (sum, r) => sum + Number(r.amount),
      0,
    );
    const previousTotal = previousCosts.reduce(
      (sum, r) => sum + Number(r.amount),
      0,
    );

    let changePercentage = 0;
    if (previousTotal > 0) {
      changePercentage = Number(
        (((currentTotal - previousTotal) / previousTotal) * 100).toFixed(2),
      );
    }

    return {
      tenantSlug,
      currentMonth: {
        period: currentMonthStr,
        cost: Number(currentTotal.toFixed(2)),
        currency: currentCosts[0]?.currency ?? 'USD',
      },
      previousMonth: {
        period: prevMonthStr,
        cost: Number(previousTotal.toFixed(2)),
      },
      changePercentage,
      lastUpdatedAt:
        latestRecord?.syncedAt.toISOString() ?? now.toISOString(),
    };
  }

  async getCostTrend(tenantSlug: string, months = 6) {
    await this.clients.findBySlugOrThrow(tenantSlug);

    const now = new Date();
    const startDate = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months + 1, 1),
    );

    const records = await this.db.tenantAwsCostDaily.findMany({
      where: {
        tenantSlug,
        usageDate: { gte: startDate },
      },
      orderBy: { usageDate: 'asc' },
    });

    // Group by Month
    const monthlyMap = new Map<string, number>();
    // Group daily for current month
    const dailyMap = new Map<string, number>();

    const currentMonthPrefix = now.toISOString().substring(0, 7);

    for (const r of records) {
      const dateStr = r.usageDate.toISOString().substring(0, 10);
      const monthStr = dateStr.substring(0, 7);
      const amount = Number(r.amount);

      monthlyMap.set(monthStr, (monthlyMap.get(monthStr) ?? 0) + amount);

      if (monthStr === currentMonthPrefix) {
        dailyMap.set(dateStr, (dailyMap.get(dateStr) ?? 0) + amount);
      }
    }

    const monthlyTrend: TenantCostTrendItem[] = Array.from(monthlyMap.entries()).map(
      ([period, cost]) => ({
        period,
        cost: Number(cost.toFixed(2)),
      }),
    );

    const dailyTrend: TenantCostTrendItem[] = Array.from(dailyMap.entries()).map(
      ([period, cost]) => ({
        period,
        cost: Number(cost.toFixed(2)),
      }),
    );

    return {
      tenantSlug,
      monthly: monthlyTrend,
      dailyCurrentMonth: dailyTrend,
    };
  }

  async getCostByService(tenantSlug: string, month?: string): Promise<TenantServiceCostItem[]> {
    await this.clients.findBySlugOrThrow(tenantSlug);

    const now = new Date();
    let startDate: Date;
    let endDate: Date;

    if (month && /^\d{4}-\d{2}$/.test(month)) {
      const [year, m] = month.split('-').map((v) => parseInt(v, 10));
      startDate = new Date(Date.UTC(year, m - 1, 1));
      endDate = new Date(Date.UTC(year, m, 1));
    } else {
      startDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      endDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    }

    const records = await this.db.tenantAwsCostDaily.findMany({
      where: {
        tenantSlug,
        usageDate: {
          gte: startDate,
          lt: endDate,
        },
      },
    });

    const serviceMap = new Map<string, number>();
    let total = 0;

    for (const r of records) {
      const amt = Number(r.amount);
      serviceMap.set(r.service, (serviceMap.get(r.service) ?? 0) + amt);
      total += amt;
    }

    const items: TenantServiceCostItem[] = [];
    for (const [service, cost] of serviceMap.entries()) {
      const roundedCost = Number(cost.toFixed(2));
      const percentage = total > 0 ? Number(((cost / total) * 100).toFixed(1)) : 0;
      items.push({
        service,
        cost: roundedCost,
        percentage,
      });
    }

    return items.sort((a, b) => b.cost - a.cost);
  }
}
