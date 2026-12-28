import { Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import type { Prisma } from '@clm/client-database';
import { ApiError } from '../common/api-error.js';
import { toLowerSnake, uniqueCode } from '../common/codes.js';
import { paginated, parseListQuery } from '../common/list-query.js';
import type {
  CreateFeatureDto,
  FeatureListRequestDto,
  FeatureMutationStatusResponseDto,
  FeatureResponseDto,
  UpdateFeatureDto,
} from './dto/feature-dto.js';

@Injectable()
export class FeaturesService {
  constructor(private readonly db: PrismaService) {}

  private serialize(row: {
    id: string;
    name: string;
    code: string;
    description: string | null;
    isActive: boolean;
    order: number;
    createdAt: Date;
    updatedAt: Date;
  }): FeatureResponseDto {
    return {
      id: row.id,
      name: row.name,
      code: row.code,
      description: row.description,
      status: row.isActive ? 'active' : 'inactive',
      order: row.order,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  async findAll(query: FeatureListRequestDto) {
    const { page, pageSize, search, sortBy, sortOrder, skip } =
      parseListQuery(query);
    const dir = sortOrder as Prisma.SortOrder;
    const isActive =
      query.status === 'active'
        ? true
        : query.status === 'inactive'
          ? false
          : undefined;
    const where: Prisma.FeatureWhereInput = {
      ...(isActive !== undefined ? { isActive } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { code: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const orderBy: Prisma.FeatureOrderByWithRelationInput[] =
      sortBy === 'name'
        ? [{ name: dir }]
        : sortBy === 'status'
          ? [{ isActive: dir }]
          : sortBy === 'createdAt'
            ? [{ createdAt: dir }]
            : [
                {
                  order:
                    sortBy === 'order' || sortBy === 'sortOrder' ? dir : 'asc',
                },
                { name: 'asc' },
              ];

    const [items, total] = await Promise.all([
      this.db.feature.findMany({ where, orderBy, skip, take: pageSize }),
      this.db.feature.count({ where }),
    ]);
    return paginated(
      items.map((item) => this.serialize(item)),
      total,
      page,
      pageSize,
    );
  }

  async create(
    data: CreateFeatureDto,
    actorId: string,
  ): Promise<FeatureMutationStatusResponseDto> {
    if (!data.name?.trim()) {
      throw new ApiError('VALIDATION_ERROR', 'Name is required.');
    }
    const code = await uniqueCode(
      toLowerSnake(data.name),
      async (c) => {
        const row = await this.db.feature.findUnique({ where: { code: c } });
        return Boolean(row);
      },
      'Feature already exists.',
    );
    try {
      await this.db.feature.create({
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
    } catch {
      throw new ApiError('CODE_ALREADY_EXISTS', 'Feature already exists.');
    }
    return { success: true, message: 'Feature created successfully.' };
  }

  async update(
    id: string,
    data: UpdateFeatureDto,
    actorId: string,
  ): Promise<FeatureMutationStatusResponseDto> {
    await this.ensureExists(id);
    if (data.name !== undefined && !data.name.trim()) {
      throw new ApiError('VALIDATION_ERROR', 'Name is required.');
    }
    await this.db.feature.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name.trim() } : {}),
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
    return { success: true, message: 'Feature updated successfully.' };
  }

  private async ensureExists(id: string) {
    const row = await this.db.feature.findUnique({ where: { id } });
    if (!row) throw new ApiError('ENTITY_NOT_FOUND', 'Feature not found.');
    return row;
  }
}
