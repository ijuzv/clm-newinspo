import { Injectable } from '@nestjs/common';
import { Prisma, PrismaService } from '@clm/client-database';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ApiError } from '../user-management/common/api-error.js';
import { resolveActorProfileId } from '../user-management/common/actor.js';
import {
  paginated,
  parseListQuery,
  type ListQuery,
} from '../user-management/common/list-query.js';

export type RfpCategoryDto = {
  id: string;
  name: string;
  isActive: boolean;
  createdAt: Date;
};

/** Keep the stored code stable and consistent with the seeded categories. */
export function categoryNameAndCode(input: unknown): {
  name: string;
  code: string;
} {
  if (typeof input !== 'string') {
    throw new ApiError('VALIDATION_ERROR', 'Category name is required.');
  }
  const name = input.trim().replace(/\s+/g, ' ');
  if (!name) {
    throw new ApiError('VALIDATION_ERROR', 'Category name is required.');
  }
  if (
    name.length > 150 ||
    !/^[A-Za-z &]+$/.test(name) ||
    !/[A-Za-z]/.test(name)
  ) {
    throw new ApiError(
      'VALIDATION_ERROR',
      'Use letters, spaces, and & only (maximum 150 characters).',
    );
  }
  const code = name
    .toLowerCase()
    .replace(/&/g, ' ')
    .trim()
    .replace(/\s+/g, '_');
  if (code.length > 50) {
    throw new ApiError('VALIDATION_ERROR', 'Category name is too long.');
  }
  return { name, code };
}

@Injectable()
export class RfpCategoriesService {
  constructor(private readonly db: PrismaService) {}

  async list(query: ListQuery) {
    const { page, pageSize, search, sortBy, sortOrder, skip } =
      parseListQuery(query);
    const isActive =
      query.status === 'active'
        ? true
        : query.status === 'inactive'
          ? false
          : undefined;
    const where: Prisma.rfpCategoryOptionWhereInput = {
      ...(isActive !== undefined ? { isActive } : {}),
      ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
    };
    const direction = sortOrder as Prisma.SortOrder;
    const orderBy: Prisma.rfpCategoryOptionOrderByWithRelationInput[] = [
      sortBy === 'status'
        ? { isActive: direction }
        : sortBy === 'createdAt'
          ? { createdAt: direction }
          : { name: direction },
      { id: 'asc' },
    ];
    const [items, total] = await Promise.all([
      this.db.rfpCategoryOption.findMany({
        where,
        orderBy,
        skip,
        take: pageSize,
        select: { id: true, name: true, isActive: true, createdAt: true },
      }),
      this.db.rfpCategoryOption.count({ where }),
    ]);
    return paginated(items, total, page, pageSize);
  }

  async create(
    session: UserSession,
    body: { name?: unknown },
  ): Promise<RfpCategoryDto> {
    const { name, code } = categoryNameAndCode(body?.name);
    const existing = await this.db.rfpCategoryOption.findUnique({
      where: { code },
      select: { id: true },
    });
    if (existing) {
      throw new ApiError(
        'CODE_ALREADY_EXISTS',
        'A matching category already exists.',
      );
    }

    const actorId = await resolveActorProfileId(this.db, session);
    try {
      return await this.db.rfpCategoryOption.create({
        data: {
          name,
          code,
          isActive: true,
          createdBy: actorId,
          updatedBy: actorId,
        },
        select: {
          id: true,
          name: true,
          isActive: true,
          createdAt: true,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ApiError(
          'CODE_ALREADY_EXISTS',
          'A matching category already exists.',
        );
      }
      throw error;
    }
  }
}
