import { Injectable } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { ROLE_CODES } from '../../common/constants.js';
import { ApiError } from '../../common/api-error.js';

@Injectable()
export class RolesService {
  constructor(private readonly db: AdminPrismaService) {}

  findAll() {
    return this.db.role.findMany({
      where: {
        isActive: true,
        // Guest is invite-only; not assignable / listed in UM
        code: { not: ROLE_CODES.GUEST },
      },
      include: {
        _count: { select: { rolePermissions: true, userMappings: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async findOne(id: string) {
    const role = await this.db.role.findUnique({
      where: { id },
      include: {
        rolePermissions: {
          where: { isActive: true },
          include: {
            component: true,
            module: true,
          },
        },
      },
    });
    if (!role) throw new ApiError('ENTITY_NOT_FOUND', 'Role not found.');
    return role;
  }

  async create(
    data: { name: string; code: string; description?: string },
    actorId: string,
  ) {
    const code = data.code.trim().toLowerCase();
    const existing = await this.db.role.findUnique({ where: { code } });
    if (existing) {
      throw new ApiError('CODE_ALREADY_EXISTS', 'Role code already exists.');
    }
    return this.db.role.create({
      data: {
        name: data.name.trim(),
        code,
        description: data.description ?? null,
        createdBy: actorId,
        updatedBy: actorId,
      },
    });
  }

  async update(
    id: string,
    data: {
      name?: string;
      description?: string | null;
      isActive?: boolean;
    },
    actorId: string,
  ) {
    const role = await this.db.role.findUnique({ where: { id } });
    if (!role) throw new ApiError('ENTITY_NOT_FOUND', 'Role not found.');
    return this.db.role.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name.trim() } : {}),
        ...(data.description !== undefined
          ? { description: data.description }
          : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        updatedBy: actorId,
      },
    });
  }

  async remove(id: string) {
    const role = await this.db.role.findUnique({
      where: { id },
      include: { _count: { select: { userMappings: true } } },
    });
    if (!role) throw new ApiError('ENTITY_NOT_FOUND', 'Role not found.');
    if (role.isSystemRole) {
      throw new ApiError(
        'SYSTEM_ROLE_PROTECTED',
        'System roles cannot be deleted.',
      );
    }
    if (role._count.userMappings > 0) {
      throw new ApiError(
        'ROLE_HAS_USERS',
        'Role has assigned users and cannot be deleted.',
      );
    }
    await this.db.rolePermission.deleteMany({ where: { roleId: id } });
    await this.db.role.delete({ where: { id } });
    return { success: true };
  }
}
