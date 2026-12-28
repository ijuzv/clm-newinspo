import { Injectable } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';

export type DashboardSummary = {
  tenants: {
    total: number;
    byStatus: Record<string, number>;
  };
  registrationsPending: number;
  provisioning: {
    open: number;
    blocked: number;
    completed: number;
  };
  activationReady: number;
  usersActive: number;
};

@Injectable()
export class DashboardService {
  constructor(private readonly db: AdminPrismaService) {}

  async getSummary(): Promise<DashboardSummary> {
    const [
      tenantGroups,
      registrationsPending,
      provisioningGroups,
      activationReady,
      usersActive,
    ] = await Promise.all([
      this.db.tenant.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.db.tenant.count({
        where: { status: 'pending_review' },
      }),
      this.db.tenantProvisioning.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.db.tenant.count({
        where: { status: 'provisioned' },
      }),
      this.db.userProfile.count({
        where: { isActive: true },
      }),
    ]);

    const byStatus: Record<string, number> = {};
    let total = 0;
    for (const row of tenantGroups) {
      byStatus[row.status] = row._count._all;
      total += row._count._all;
    }

    const provisioning = { open: 0, blocked: 0, completed: 0 };
    for (const row of provisioningGroups) {
      const n = row._count._all;
      if (row.status === 'completed') provisioning.completed += n;
      else if (row.status === 'blocked') provisioning.blocked += n;
      else provisioning.open += n;
    }

    return {
      tenants: { total, byStatus },
      registrationsPending,
      provisioning,
      activationReady,
      usersActive,
    };
  }
}
