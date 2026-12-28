import { Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import type { Prisma } from '@clm/client-database';
import { ApiError } from '../common/api-error.js';
import { paginated, parseListQuery } from '../common/list-query.js';
import type {
  CreateModuleDto,
  ModuleListRequestDto,
  ModuleMutationStatusResponseDto,
  ModuleResponseDto,
  UpdateModuleDto,
} from './dto/module-dto.js';

@Injectable()
export class ModulesService {
  constructor(private readonly db: PrismaService) {}

  async findAll(query: ModuleListRequestDto) {
    const { page, pageSize, search, sortBy, sortOrder, skip } =
      parseListQuery(query);
    const order = sortOrder as Prisma.SortOrder;
    const isActive =
      query.status === 'active'
        ? true
        : query.status === 'inactive'
          ? false
          : undefined;
    const where: Prisma.ModuleWhereInput = {
      ...(isActive !== undefined ? { isActive } : {}),
      ...(query.featureId ? { featureId: query.featureId } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { code: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const orderBy: Prisma.ModuleOrderByWithRelationInput[] =
      sortBy === 'name'
        ? [{ name: order }]
        : sortBy === 'status'
          ? [{ isActive: order }]
          : sortBy === 'createdAt'
            ? [{ createdAt: order }]
            : [
                { feature: { order: 'asc' } },
                {
                  order:
                    sortBy === 'order' || sortBy === 'sortOrder'
                      ? order
                      : 'asc',
                },
                { name: 'asc' },
              ];

    const [items, total] = await Promise.all([
      this.db.module.findMany({
        where,
        orderBy,
        skip,
        take: pageSize,
        include: { feature: { select: { name: true } } },
      }),
      this.db.module.count({ where }),
    ]);
    return paginated(
      items.map(
        (m): ModuleResponseDto => ({
          id: m.id,
          featureId: m.featureId,
          featureName: m.feature?.name ?? null,
          name: m.name,
          code: m.code,
          description: m.description,
          status: m.isActive ? 'active' : 'inactive',
          order: m.order,
          createdAt: m.createdAt,
          updatedAt: m.updatedAt,
        }),
      ),
      total,
      page,
      pageSize,
    );
  }

  async create(
    data: CreateModuleDto,
    actorId: string,
  ): Promise<ModuleMutationStatusResponseDto> {
    await this.db.module.create({
      data: {
        name: data.name,
        code: data.code,
        featureId: data.featureId ?? null,
        description: data.description,
        isActive: data.status !== 'inactive',
        createdBy: actorId,
        updatedBy: actorId,
        updatedAt: new Date(),
      },
    });
    return { success: true, message: 'Module created successfully.' };
  }

  async update(
    id: string,
    data: UpdateModuleDto,
    actorId: string,
  ): Promise<ModuleMutationStatusResponseDto> {
    await this.ensureExists(id);
    await this.db.module.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.code !== undefined ? { code: data.code } : {}),
        ...(data.featureId !== undefined ? { featureId: data.featureId } : {}),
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
    return { success: true, message: 'Module updated successfully.' };
  }

  private async ensureExists(id: string) {
    const row = await this.db.module.findUnique({ where: { id } });
    if (!row) throw new ApiError('ENTITY_NOT_FOUND', 'Module not found.');
    return row;
  }
}
