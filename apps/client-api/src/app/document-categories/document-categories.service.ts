import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { resolveActorProfileId } from '../user-management/common/actor.js';

export type DocumentCategoryDto = {
  id: string;
  code: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
};

export type UpsertDocumentCategoryDto = {
  code?: string;
  name?: string;
  sortOrder?: number;
  isActive?: boolean;
};

const OTHER_CODE = 'other';

@Injectable()
export class DocumentCategoriesService {
  constructor(private readonly db: PrismaService) {}

  async list(activeOnly = true): Promise<{ items: DocumentCategoryDto[] }> {
    const rows = await this.db.documentCategories.findMany({
      where: activeOnly ? { isActive: true } : undefined,
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        sortOrder: true,
        isActive: true,
      },
    });
    return { items: rows };
  }

  async getById(id: string): Promise<DocumentCategoryDto> {
    const row = await this.db.documentCategories.findFirst({
      where: { id },
      select: {
        id: true,
        code: true,
        name: true,
        sortOrder: true,
        isActive: true,
      },
    });
    if (!row) throw new NotFoundException('Document category not found');
    return row;
  }

  async create(
    session: UserSession,
    dto: UpsertDocumentCategoryDto,
  ): Promise<DocumentCategoryDto> {
    const code = normalizeCode(dto.code);
    const name = requiredName(dto.name);
    if (!code) throw new BadRequestException('code is required');
    const actorId = await resolveActorProfileId(this.db, session);
    try {
      return await this.db.documentCategories.create({
        data: {
          code,
          name,
          sortOrder:
            typeof dto.sortOrder === 'number' && Number.isFinite(dto.sortOrder)
              ? Math.trunc(dto.sortOrder)
              : 0,
          isActive: dto.isActive !== false,
          createdBy: actorId,
          updatedBy: actorId,
        },
        select: {
          id: true,
          code: true,
          name: true,
          sortOrder: true,
          isActive: true,
        },
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException(`Category code already exists: ${code}`);
      }
      throw err;
    }
  }

  async update(
    id: string,
    session: UserSession,
    dto: UpsertDocumentCategoryDto,
  ): Promise<DocumentCategoryDto> {
    const existing = await this.getById(id);
    const actorId = await resolveActorProfileId(this.db, session);
    const code =
      dto.code !== undefined ? normalizeCode(dto.code) : existing.code;
    if (!code) throw new BadRequestException('code is required');
    if (existing.code === OTHER_CODE && code !== OTHER_CODE) {
      throw new BadRequestException('Cannot change code of the other category');
    }
    try {
      return await this.db.documentCategories.update({
        where: { id },
        data: {
          code,
          name: dto.name !== undefined ? requiredName(dto.name) : undefined,
          sortOrder:
            typeof dto.sortOrder === 'number' && Number.isFinite(dto.sortOrder)
              ? Math.trunc(dto.sortOrder)
              : undefined,
          isActive:
            dto.isActive !== undefined ? Boolean(dto.isActive) : undefined,
          updatedBy: actorId,
          updatedAt: new Date(),
        },
        select: {
          id: true,
          code: true,
          name: true,
          sortOrder: true,
          isActive: true,
        },
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException(`Category code already exists: ${code}`);
      }
      throw err;
    }
  }

  async deactivate(id: string, session: UserSession): Promise<DocumentCategoryDto> {
    const existing = await this.getById(id);
    if (existing.code === OTHER_CODE) {
      throw new BadRequestException('Cannot deactivate the other category');
    }
    const actorId = await resolveActorProfileId(this.db, session);
    return this.db.documentCategories.update({
      where: { id },
      data: {
        isActive: false,
        updatedBy: actorId,
        updatedAt: new Date(),
      },
      select: {
        id: true,
        code: true,
        name: true,
        sortOrder: true,
        isActive: true,
      },
    });
  }
}

function normalizeCode(raw: string | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toLowerCase().replace(/\s+/g, '_');
  return code || null;
}

function requiredName(raw: string | undefined): string {
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (!name) throw new BadRequestException('name is required');
  return name;
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === 'P2002'
  );
}
