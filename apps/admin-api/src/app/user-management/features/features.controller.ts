import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AdminPrismaService } from '@clm/admin-database';
import { PermissionsGuard } from '../../common/permissions.guard.js';
import { RequirePermission } from '../../common/require-permission.decorator.js';
import { PERMISSIONS } from '../../common/permissions.constants.js';
import { resolveActorProfileId } from '../common/actor.js';
import { ApiError } from '../../common/api-error.js';

@Controller('user-management/features')
@UseGuards(PermissionsGuard)
export class FeaturesController {
  constructor(private readonly db: AdminPrismaService) {}

  @Get()
  @RequirePermission(PERMISSIONS.VIEW_FEATURE_TAB)
  findAll() {
    return this.db.feature.findMany({
      where: { isActive: true },
      include: { _count: { select: { modules: true } } },
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
    });
  }

  @Patch(':id')
  @RequirePermission(PERMISSIONS.EDIT_FEATURE_PAGE)
  async update(
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      description?: string | null;
      isActive?: boolean;
      order?: number;
    },
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    const existing = await this.db.feature.findUnique({ where: { id } });
    if (!existing) throw new ApiError('ENTITY_NOT_FOUND', 'Feature not found.');
    return this.db.feature.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name.trim() } : {}),
        ...(body.description !== undefined
          ? { description: body.description }
          : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        ...(body.order !== undefined ? { order: body.order } : {}),
        updatedBy: actorId,
      },
    });
  }
}
