import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AdminPrismaService } from '@clm/admin-database';
import { PermissionsGuard } from '../../common/permissions.guard.js';
import { RequirePermission } from '../../common/require-permission.decorator.js';
import { PERMISSIONS } from '../../common/permissions.constants.js';
import { resolveActorProfileId } from '../common/actor.js';
import { ApiError } from '../../common/api-error.js';

@Controller('user-management/modules')
@UseGuards(PermissionsGuard)
export class ModulesController {
  constructor(private readonly db: AdminPrismaService) {}

  @Get()
  @RequirePermission(PERMISSIONS.VIEW_MODULES_TAB)
  findAll() {
    return this.db.module.findMany({
      where: { isActive: true },
      include: {
        feature: true,
        _count: { select: { components: true } },
      },
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
    });
  }

  @Patch(':id')
  @RequirePermission(PERMISSIONS.EDIT_MODULE_PAGE)
  async update(
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      description?: string | null;
      isActive?: boolean;
      order?: number;
      pageUrl?: string | null;
      logoUrl?: string | null;
    },
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    const existing = await this.db.module.findUnique({ where: { id } });
    if (!existing) throw new ApiError('ENTITY_NOT_FOUND', 'Module not found.');
    return this.db.module.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name.trim() } : {}),
        ...(body.description !== undefined
          ? { description: body.description }
          : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        ...(body.order !== undefined ? { order: body.order } : {}),
        ...(body.pageUrl !== undefined ? { pageUrl: body.pageUrl } : {}),
        ...(body.logoUrl !== undefined ? { logoUrl: body.logoUrl } : {}),
        updatedBy: actorId,
      },
    });
  }
}
