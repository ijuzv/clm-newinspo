import { Injectable, Logger } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { CostExplorerService } from './cost-explorer.service.js';

@Injectable()
export class CostSyncService {
  private readonly logger = new Logger(CostSyncService.name);

  constructor(
    private readonly db: AdminPrismaService,
    private readonly costExplorer: CostExplorerService,
  ) {}

  async syncRecentCosts(daysBack = 14): Promise<{ syncedCount: number; errors: number }> {
    const end = new Date();
    end.setDate(end.getDate() + 1); // Cost Explorer endDate is exclusive
    const start = new Date();
    start.setDate(start.getDate() - daysBack);

    const startDateStr = start.toISOString().split('T')[0];
    const endDateStr = end.toISOString().split('T')[0];

    this.logger.log(`Starting AWS Cost Explorer sync from ${startDateStr} to ${endDateStr}`);

    const records = await this.costExplorer.fetchAllTenantsDailyCosts(
      startDateStr,
      endDateStr,
    );

    let syncedCount = 0;
    let errors = 0;

    // Cache clients by slug
    const clients = await this.db.client.findMany();
    const clientMap = new Map(clients.map((c) => [c.slug, c.id]));

    // Also include any tenants from clients.tenants
    const tenants = await this.db.tenant.findMany({ include: { region: true } });
    for (const t of tenants) {
      if (!clientMap.has(t.slug)) {
        try {
          const created = await this.db.client.upsert({
            where: { slug: t.slug },
            create: {
              slug: t.slug,
              name: t.name,
              status: t.status,
              region: t.region?.code ?? 'ap-southeast-2',
            },
            update: {},
          });
          clientMap.set(t.slug, created.id);
        } catch {
          // ignore
        }
      }
    }

    for (const record of records) {
      const targetSlugs = [record.tenantSlug];
      if (record.tenantSlug === 'acme-corporation' && clientMap.has('acme')) {
        targetSlugs.push('acme');
      } else if (record.tenantSlug === 'acme' && clientMap.has('acme-corporation')) {
        targetSlugs.push('acme-corporation');
      }

      for (const targetSlug of targetSlugs) {
        const clientId = clientMap.get(targetSlug);
        if (!clientId) continue;

        try {
          const usageDate = new Date(`${record.usageDate}T00:00:00Z`);

          await this.db.tenantAwsCostDaily.upsert({
            where: {
              tenantSlug_usageDate_service: {
                tenantSlug: targetSlug,
                usageDate,
                service: record.service,
              },
            },
            create: {
              clientId,
              tenantSlug: targetSlug,
              usageDate,
              service: record.service,
              amount: record.amount,
              currency: record.currency,
              syncedAt: new Date(),
            },
            update: {
              amount: record.amount,
              currency: record.currency,
              syncedAt: new Date(),
            },
          });
          syncedCount++;
        } catch (err) {
          this.logger.error(
            `Failed to upsert cost record for ${targetSlug} on ${record.usageDate}:`,
            err,
          );
          errors++;
        }
      }
    }

    this.logger.log(`Completed AWS Cost sync: ${syncedCount} records synced, ${errors} errors.`);
    return { syncedCount, errors };
  }
}
