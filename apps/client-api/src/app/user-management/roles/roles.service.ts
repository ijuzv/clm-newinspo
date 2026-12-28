import { Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import type { Prisma } from '@clm/client-database';
import { ApiError } from '../common/api-error.js';
import { toLowerSnake, uniqueCode } from '../common/codes.js';
import {
  paginated,
  parseListQuery,
  type ListQuery,
} from '../common/list-query.js';
import {
  ROLE_CODES,
  UM_HIDDEN_ROLE_CODES,
  isUmHiddenRoleCode,
} from '../../common/constants.js';
import type {
  CreateRoleDto,
  RoleDetailResponseDto,
  RoleMutationStatusResponseDto,
  RolePermissionOptionDto,
  RoleResponseDto,
  UpdateRoleDto,
} from './dto/role-dto.js';

@Injectable()
export class RolesService {
  constructor(private readonly db: PrismaService) {}

  async findAll(query: ListQuery) {
    const { page, pageSize, search, sortBy, sortOrder, skip } =
      parseListQuery(query);
    const order = sortOrder as Prisma.SortOrder;
    const isActive =
      query.status === 'active'
        ? true
        : query.status === 'inactive'
          ? false
          : undefined;
    const where: Prisma.RoleWhereInput = {
      code: { notIn: [...UM_HIDDEN_ROLE_CODES] },
      ...(isActive !== undefined ? { isActive } : {}),
      ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
    };
    const orderBy: Prisma.RoleOrderByWithRelationInput =
      sortBy === 'name'
        ? { name: order }
        : sortBy === 'status'
          ? { isActive: order }
          : { createdAt: order };

    const [rows, total] = await Promise.all([
      this.db.role.findMany({
        where,
        orderBy,
        skip,
        take: pageSize,
        include: {
          _count: { select: { rolePermissions: true } },
          createdByProfile: { select: { firstName: true, lastName: true } },
          updatedByProfile: { select: { firstName: true, lastName: true } },
        },
      }),
      this.db.role.count({ where }),
    ]);
    const allPermCount = await this.db.component.count({
      where: {
        isActive: true,
        OR: [{ code: { endsWith: '_page' } }, { code: { endsWith: '_tab' } }],
      },
    });
    const items = rows.map((r): RoleResponseDto => {
      const createdByName = r.createdByProfile
        ? `${r.createdByProfile.firstName} ${r.createdByProfile.lastName}`.trim() ||
          null
        : null;
      const updatedByName = r.updatedByProfile
        ? `${r.updatedByProfile.firstName} ${r.updatedByProfile.lastName}`.trim() ||
          null
        : null;
      return {
        id: r.id,
        name: r.name,
        code: r.code,
        description: r.description,
        status: r.isActive ? 'active' : 'inactive',
        isSystem: r.code === ROLE_CODES.ADMIN,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        createdByName,
        updatedByName,
        permissionCount:
          r.code === ROLE_CODES.ADMIN
            ? allPermCount
            : r._count.rolePermissions,
      };
    });
    return paginated(items, total, page, pageSize);
  }

  async findOne(id: string): Promise<RoleDetailResponseDto> {
    const role = await this.db.role.findUnique({
      where: { id },
      include: { rolePermissions: { select: { componentId: true } } },
    });
    if (!role || isUmHiddenRoleCode(role.code)) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Role not found.');
    }
    const allPermissions = await this.db.component.findMany({
      where: {
        isActive: true,
        OR: [{ code: { endsWith: '_page' } }, { code: { endsWith: '_tab' } }],
      },
      orderBy: [
        { module: { order: 'asc' } },
        { order: 'asc' },
        { name: 'asc' },
      ],
      include: { module: { select: { name: true } } },
    });
    const permissionIds =
      role.code === ROLE_CODES.ADMIN
        ? allPermissions.map((p) => p.id)
        : role.rolePermissions.map((rp) => rp.componentId);
    return {
      id: role.id,
      name: role.name,
      code: role.code,
      description: role.description,
      status: role.isActive ? 'active' : 'inactive',
      isSystem: role.code === ROLE_CODES.ADMIN,
      permissionIds,
      allPermissions: allPermissions.map(
        (p): RolePermissionOptionDto => ({
          id: p.id,
          moduleId: p.moduleId,
          moduleName: p.module.name,
          name: p.name,
          key: p.code,
        }),
      ),
      createdAt: role.createdAt,
      updatedAt: role.updatedAt,
    };
  }

  async create(
    data: CreateRoleDto,
    actorId: string,
  ): Promise<RoleMutationStatusResponseDto> {
    if (!data.name?.trim()) {
      throw new ApiError('VALIDATION_ERROR', 'Name is required.');
    }
    const code = await uniqueCode(
      toLowerSnake(data.name),
      async (c) => {
        const row = await this.db.role.findUnique({ where: { code: c } });
        return Boolean(row);
      },
      'Role already exists.',
    );
    const created = await this.db.role.create({
      data: {
        name: data.name.trim(),
        code,
        description: data.description,
        isActive: data.status !== 'inactive',
        createdBy: actorId,
        updatedBy: actorId,
        updatedAt: new Date(),
      },
    });
    if (data.permissionIds?.length) {
      const components = await this.db.component.findMany({
        where: { id: { in: data.permissionIds } },
        select: { id: true, moduleId: true },
      });
      await this.db.rolePermission.createMany({
        data: components.map((c) => ({
          roleId: created.id,
          componentId: c.id,
          moduleId: c.moduleId,
          isActive: true,
          createdBy: actorId,
          updatedBy: actorId,
          updatedAt: new Date(),
        })),
      });
    }
    return { success: true, message: 'Role created successfully.' };
  }

  async update(
    id: string,
    data: UpdateRoleDto,
    actorId: string,
  ): Promise<RoleMutationStatusResponseDto> {
    const role = await this.ensureExists(id);
    if (role.code === ROLE_CODES.ADMIN || isUmHiddenRoleCode(role.code)) {
      throw new ApiError(
        'SYSTEM_ROLE_PROTECTED',
        'This role cannot be modified.',
      );
    }
    await this.db.role.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined
          ? { description: data.description }
          : {}),
        ...(data.status !== undefined
          ? { isActive: data.status === 'active' }
          : {}),
        updatedBy: actorId,
        updatedAt: new Date(),
      },
    });
    if (data.permissionIds !== undefined) {
      await this.db.rolePermission.deleteMany({ where: { roleId: id } });
      if (data.permissionIds.length) {
        const components = await this.db.component.findMany({
          where: { id: { in: data.permissionIds } },
          select: { id: true, moduleId: true },
        });
        await this.db.rolePermission.createMany({
          data: components.map((c) => ({
            roleId: id,
            moduleId: c.moduleId,
            componentId: c.id,
            isActive: true,
            createdBy: actorId,
            updatedBy: actorId,
            updatedAt: new Date(),
          })),
          skipDuplicates: true,
        });
      }
    }
    return { success: true, message: 'Role updated successfully.' };
  }

  private async ensureExists(id: string) {
    const row = await this.db.role.findUnique({ where: { id } });
    if (!row) throw new ApiError('ENTITY_NOT_FOUND', 'Role not found.');
    return row;
  }
}
