import { Controller, Get, UseGuards } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { PermissionsGuard } from '../../common/permissions.guard.js';
import { RequirePermission } from '../../common/require-permission.decorator.js';
import { PERMISSIONS } from '../../common/permissions.constants.js';

@Controller('user-management/permissions')
@UseGuards(PermissionsGuard)
export class PermissionsController {
  constructor(private readonly db: AdminPrismaService) {}

  /** Read-only permission catalog (no role grant CRUD). */
  @Get()
  @RequirePermission(PERMISSIONS.VIEW_PERMISSION_TAB)
  async list() {
    const components = await this.db.component.findMany({
      where: { isActive: true },
      include: {
        module: { include: { feature: true } },
      },
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
    });

    return components.map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      description: c.description,
      moduleId: c.moduleId,
      moduleCode: c.module.code,
      moduleName: c.module.name,
      featureId: c.module.featureId,
      featureCode: c.module.feature?.code ?? null,
      featureName: c.module.feature?.name ?? null,
      featureDescription: c.module.feature?.description ?? null,
    }));
  }
}
