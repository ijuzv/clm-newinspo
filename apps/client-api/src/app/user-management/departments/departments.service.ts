import { Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import type { Prisma } from '@clm/client-database';
import { SELECTABLE_DEPARTMENT } from '../../common/constants.js';
import { ApiError } from '../common/api-error.js';
import { toLowerSnake, uniqueCode } from '../common/codes.js';
import {
  paginated,
  parseListQuery,
  type ListQuery,
} from '../common/list-query.js';
import type {
  CreateDepartmentDto,
  UpdateDepartmentDto,
} from './dto/department-request.dto.js';
import type {
  DepartmentMutationStatusResponseDto,
  DepartmentResponseDto,
} from './dto/department-response.dto.js';

@Injectable()
export class DepartmentsService {
  constructor(private readonly db: PrismaService) {}

  private serialize(row: {
    id: string;
    name: string;
    code: string;
    description: string | null;
    isActive: boolean;
    isSystemDepartment: boolean;
    createdAt: Date;
    updatedAt: Date;
    createdByProfile?: { firstName: string; lastName: string } | null;
    updatedByProfile?: { firstName: string; lastName: string } | null;
  }): DepartmentResponseDto {
    const createdByName = row.createdByProfile
      ? `${row.createdByProfile.firstName} ${row.createdByProfile.lastName}`.trim() ||
        null
      : null;
    const updatedByName = row.updatedByProfile
      ? `${row.updatedByProfile.firstName} ${row.updatedByProfile.lastName}`.trim() ||
        null
      : null;
    return {
      id: row.id,
      name: row.name,
      code: row.code,
      description: row.description,
      status: row.isActive ? 'active' : 'inactive',
      isSystemDepartment: row.isSystemDepartment,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      createdByName,
      updatedByName,
    };
  }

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
    const where: Prisma.DepartmentWhereInput = {
      ...SELECTABLE_DEPARTMENT,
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
    const orderBy: Prisma.DepartmentOrderByWithRelationInput =
      sortBy === 'name'
        ? { name: order }
        : sortBy === 'code'
          ? { code: order }
          : sortBy === 'status'
            ? { isActive: order }
            : { createdAt: order };

    const [items, total] = await Promise.all([
      this.db.department.findMany({
        where,
        orderBy,
        skip,
        take: pageSize,
        include: {
          createdByProfile: { select: { firstName: true, lastName: true } },
          updatedByProfile: { select: { firstName: true, lastName: true } },
        },
      }),
      this.db.department.count({ where }),
    ]);
    return paginated(
      items.map((item) => this.serialize(item)),
      total,
      page,
      pageSize,
    );
  }

  async create(
    data: CreateDepartmentDto,
    actorId: string,
  ): Promise<DepartmentMutationStatusResponseDto> {
    if (!data.name?.trim()) {
      throw new ApiError('VALIDATION_ERROR', 'Name is required.');
    }
    const code = await uniqueCode(
      toLowerSnake(data.name),
      async (c) => {
        const row = await this.db.department.findUnique({ where: { code: c } });
        return Boolean(row);
      },
      'Department already exists.',
    );
    try {
      await this.db.department.create({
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
      throw new ApiError(
        'CODE_ALREADY_EXISTS',
        'Department already exists.',
      );
    }
    return { success: true, message: 'Department created successfully.' };
  }

  async update(
    id: string,
    data: UpdateDepartmentDto,
    actorId: string,
  ): Promise<DepartmentMutationStatusResponseDto> {
    const isActive =
      data.status !== undefined ? data.status === 'active' : undefined;
    await this.ensureExists(id);
    if (data.name !== undefined && !data.name.trim()) {
      throw new ApiError('VALIDATION_ERROR', 'Name is required.');
    }
    await this.db.department.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name.trim() } : {}),
        ...(data.description !== undefined
          ? { description: data.description }
          : {}),
        ...(isActive !== undefined ? { isActive } : {}),
        updatedBy: actorId,
        updatedAt: new Date(),
      },
    });
    return { success: true, message: 'Department updated successfully.' };
  }

  private async ensureExists(id: string) {
    const row = await this.db.department.findUnique({ where: { id } });
    if (!row) throw new ApiError('ENTITY_NOT_FOUND', 'Department not found.');
    return row;
  }
}
