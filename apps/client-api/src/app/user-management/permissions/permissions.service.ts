import { Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import type { Prisma } from '@clm/client-database';
import { ApiError } from '../common/api-error.js';
import { uniquePermissionKey } from '../common/codes.js';
import { paginated, parseListQuery } from '../common/list-query.js';
import type {
  ActivePermissionResponseDto,
  CreatePermissionDto,
  PermissionListRequestDto,
  PermissionMutationStatusResponseDto,
  PermissionResponseDto,
  UpdatePermissionDto,
} from './dto/permission-dto.js';

@Injectable()
export class PermissionsService {
  constructor(private readonly db: PrismaService) {}

  async findAll(query: PermissionListRequestDto) {
    const { page, pageSize, search, sortBy, sortOrder, skip } =
      parseListQuery(query);
    const order = sortOrder as Prisma.SortOrder;
    const isActive =
      query.status === 'active'
        ? true
        : query.status === 'inactive'
          ? false
          : undefined;
    const where: Prisma.ComponentWhereInput = {
      ...(isActive !== undefined ? { isActive } : {}),
      ...(query.moduleId ? { moduleId: query.moduleId } : {}),
      OR: [{ code: { endsWith: '_page' } }, { code: { endsWith: '_tab' } }],
      ...(search
        ? {
            AND: [
              {
                OR: [
                  { name: { contains: search, mode: 'insensitive' } },
                  { code: { contains: search, mode: 'insensitive' } },
                ],
              },
            ],
          }
        : {}),
    };
    const orderBy: Prisma.ComponentOrderByWithRelationInput[] =
      sortBy === 'name'
        ? [{ name: order }]
        : sortBy === 'status'
          ? [{ isActive: order }]
          : sortBy === 'createdAt'
            ? [{ createdAt: order }]
            : [
                { module: { order: 'asc' } },
                {
                  order:
                    sortBy === 'order' || sortBy === 'sortOrder'
                      ? order
                      : 'asc',
                },
                { name: 'asc' },
              ];

    const [rows, total] = await Promise.all([
      this.db.component.findMany({
        where,
        orderBy,
        skip,
        take: pageSize,
        include: { module: { select: { name: true } } },
      }),
      this.db.component.count({ where }),
    ]);
    const items = rows.map(
      (p): PermissionResponseDto => ({
        id: p.id,
        moduleId: p.moduleId,
        moduleName: p.module.name,
        name: p.name,
        key: p.code,
        description: p.description,
        status: p.isActive ? 'active' : 'inactive',
        order: p.order,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      }),
    );
    return paginated(items, total, page, pageSize);
  }

  async findAllActive(): Promise<ActivePermissionResponseDto[]> {
    return this.db.component.findMany({
      where: {
        isActive: true,
        OR: [{ code: { endsWith: '_page' } }, { code: { endsWith: '_tab' } }],
      },
      orderBy: [
        { module: { order: 'asc' } },
        { order: 'asc' },
        { name: 'asc' },
      ],
      include: { module: { select: { id: true, name: true, code: true } } },
    });
  }

  async create(
    data: CreatePermissionDto,
    actorId: string,
  ): Promise<PermissionMutationStatusResponseDto> {
    if (!data.name?.trim()) {
      throw new ApiError('VALIDATION_ERROR', 'Name is required.');
    }
    if (data.type !== 'page' && data.type !== 'tab') {
      throw new ApiError(
        'INVALID_PERMISSION_CODE',
        'Permission type must be page or tab.',
      );
    }
    const mod = await this.db.module.findUnique({
      where: { id: data.moduleId },
      select: { id: true, code: true },
    });
    if (!mod) throw new ApiError('ENTITY_NOT_FOUND', 'Module not found.');

    const key = await uniquePermissionKey(
      mod.code,
      data.name,
      data.type,
      async (c) => {
        const row = await this.db.component.findUnique({ where: { code: c } });
        return Boolean(row);
      },
      'Permission already exists.',
    );

    try {
      await this.db.component.create({
        data: {
          name: data.name.trim(),
          code: key,
          moduleId: data.moduleId,
          description: data.description,
          isActive: data.status !== 'inactive',
          createdBy: actorId,
          updatedBy: actorId,
          updatedAt: new Date(),
        },
      });
    } catch {
      throw new ApiError(
        'CODE_ALREADY_EXISTS',
        'Permission already exists.',
      );
    }
    return { success: true, message: 'Permission created successfully.' };
  }

  async update(
    id: string,
    data: UpdatePermissionDto,
    actorId: string,
  ): Promise<PermissionMutationStatusResponseDto> {
    await this.ensureExists(id);
    if (data.name !== undefined && !data.name.trim()) {
      throw new ApiError('VALIDATION_ERROR', 'Name is required.');
    }
    if (data.moduleId !== undefined) {
      const mod = await this.db.module.findUnique({
        where: { id: data.moduleId },
        select: { id: true },
      });
      if (!mod) throw new ApiError('ENTITY_NOT_FOUND', 'Module not found.');
    }
    await this.db.component.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name.trim() } : {}),
        ...(data.moduleId !== undefined ? { moduleId: data.moduleId } : {}),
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
    return { success: true, message: 'Permission updated successfully.' };
  }

  private async ensureExists(id: string) {
    const row = await this.db.component.findUnique({ where: { id } });
    if (!row) throw new ApiError('ENTITY_NOT_FOUND', 'Permission not found.');
    return row;
  }
}
