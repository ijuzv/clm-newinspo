import { Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { ApiError } from '../common/api-error.js';
import { toLowerSnake } from '../common/codes.js';
import type {
  ImportDepartmentItemDto,
  ImportDepartmentRowResultDto,
  ImportDepartmentsDto,
  ImportDepartmentsResultDto,
  ImportDepartmentsValidateResponseDto,
} from './dto/department-import.dto.js';

@Injectable()
export class DepartmentsImportService {
  constructor(private readonly db: PrismaService) {}

  async validate(
    body: ImportDepartmentsDto,
  ): Promise<ImportDepartmentsValidateResponseDto> {
    const items = this.normalizeItems(body);
    if (items.length === 0) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'At least one department is required.',
      );
    }

    const codesInFile = new Map<string, number>();
    const rows: ImportDepartmentRowResultDto[] = items.map((item, index) => {
      const row = index + 2; // header is row 1
      const name = item.name.trim();
      const description = item.description?.trim() || undefined;
      const errors: string[] = [];

      if (!name) {
        errors.push('Name is required.');
      }

      const code = name ? toLowerSnake(name) : '';
      if (name && !code) {
        errors.push('Could not generate a valid code from name.');
      }

      if (code) {
        const firstRow = codesInFile.get(code);
        if (firstRow !== undefined) {
          errors.push(
            `Duplicate code "${code}" (same as row ${firstRow}).`,
          );
        } else {
          codesInFile.set(code, row);
        }
      }

      return { row, name, description, code, errors };
    });

    const codes = rows.map((r) => r.code).filter(Boolean);
    if (codes.length > 0) {
      const existing = await this.db.department.findMany({
        where: { code: { in: codes } },
        select: { code: true },
      });
      const existingSet = new Set(existing.map((e) => e.code));
      for (const r of rows) {
        if (r.code && existingSet.has(r.code)) {
          r.errors.push(`Department code "${r.code}" already exists.`);
        }
      }
    }

    const errorCount = rows.reduce((n, r) => n + (r.errors.length > 0 ? 1 : 0), 0);
    return { valid: errorCount === 0, errorCount, rows };
  }

  async import(
    body: ImportDepartmentsDto,
    actorId: string,
  ): Promise<ImportDepartmentsResultDto> {
    const validation = await this.validate(body);
    if (!validation.valid) {
      return {
        success: false,
        created: 0,
        ...validation,
        message: 'Import blocked: fix validation errors first.',
      };
    }

    const now = new Date();
    await this.db.$transaction(
      validation.rows.map((r) =>
        this.db.department.create({
          data: {
            name: r.name,
            code: r.code,
            description: r.description,
            isActive: true,
            createdBy: actorId,
            updatedBy: actorId,
            updatedAt: now,
          },
        }),
      ),
    );

    return {
      success: true,
      created: validation.rows.length,
      valid: true,
      errorCount: 0,
      rows: validation.rows,
      message: 'Departments imported successfully.',
    };
  }

  private normalizeItems(body: ImportDepartmentsDto): ImportDepartmentItemDto[] {
    if (!body?.items || !Array.isArray(body.items)) return [];
    return body.items.map((item) => ({
      name: typeof item?.name === 'string' ? item.name : '',
      description:
        typeof item?.description === 'string' ? item.description : undefined,
    }));
  }
}
