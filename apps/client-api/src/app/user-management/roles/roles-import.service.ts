import { Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import {
  ROLE_CODES,
  isUmHiddenRoleCode,
} from '../../common/constants.js';
import { ApiError } from '../common/api-error.js';
import { toLowerSnake } from '../common/codes.js';
import {
  resolvePresetFromInput,
  resolvePresetPermissionCodes,
  type RolePermissionPresetCode,
} from './role-permission-presets.js';
import type {
  ImportRoleItemDto,
  ImportRoleRowResultDto,
  ImportRolesDto,
  ImportRolesResultDto,
  ImportRolesValidateResponseDto,
} from './dto/role-import.dto.js';

@Injectable()
export class RolesImportService {
  constructor(private readonly db: PrismaService) {}

  async validate(
    body: ImportRolesDto,
  ): Promise<ImportRolesValidateResponseDto> {
    const items = this.normalizeItems(body);
    if (items.length === 0) {
      throw new ApiError('VALIDATION_ERROR', 'At least one role is required.');
    }

    const codesInFile = new Map<string, number>();
    const rows: ImportRoleRowResultDto[] = items.map((item, index) => {
      const row = index + 2;
      const name = item.name.trim();
      const description = item.description?.trim() || undefined;
      const errors: string[] = [];

      if (!name) errors.push('Name is required.');

      const code = name ? toLowerSnake(name) : '';
      if (name && !code) {
        errors.push('Could not generate a valid code from name.');
      }
      if (code === ROLE_CODES.ADMIN || isUmHiddenRoleCode(code)) {
        errors.push('Cannot import a system role.');
      }

      const preset = resolvePresetFromInput(item.permissionPreset);
      if (!item.permissionPreset.trim()) {
        errors.push('Permission preset is required.');
      } else if (!preset) {
        errors.push(
          `Unknown permission preset "${item.permissionPreset}".`,
        );
      }

      if (code) {
        const first = codesInFile.get(code);
        if (first !== undefined) {
          errors.push(`Duplicate code "${code}" (same as row ${first}).`);
        } else {
          codesInFile.set(code, row);
        }
      }

      return {
        row,
        name,
        description,
        permissionPreset: item.permissionPreset.trim(),
        permissionPresetCode: preset ?? '',
        code,
        errors,
      };
    });

    const codes = rows.map((r) => r.code).filter(Boolean);
    if (codes.length > 0) {
      const existing = await this.db.role.findMany({
        where: { code: { in: codes } },
        select: { code: true },
      });
      const existingSet = new Set(existing.map((e) => e.code));
      for (const r of rows) {
        if (r.code && existingSet.has(r.code)) {
          r.errors.push(`Role code "${r.code}" already exists.`);
        }
      }
    }

    // Also flag duplicate names in DB (case-insensitive) that might not share code
    const names = rows.map((r) => r.name).filter(Boolean);
    if (names.length > 0) {
      const existingNames = await this.db.role.findMany({
        where: {
          OR: names.map((name) => ({
            name: { equals: name, mode: 'insensitive' as const },
          })),
        },
        select: { name: true, code: true },
      });
      const nameSet = new Set(
        existingNames.map((e) => e.name.trim().toLowerCase()),
      );
      for (const r of rows) {
        if (
          r.name &&
          nameSet.has(r.name.toLowerCase()) &&
          !r.errors.some((e) => e.includes('already exists'))
        ) {
          r.errors.push(`Role name "${r.name}" already exists.`);
        }
      }
    }

    const presetCodesNeeded = [
      ...new Set(
        rows
          .map((r) => r.permissionPresetCode)
          .filter(Boolean) as RolePermissionPresetCode[],
      ),
    ];
    const allPermissionCodes = [
      ...new Set(
        presetCodesNeeded.flatMap((p) => [...resolvePresetPermissionCodes(p)]),
      ),
    ];

    if (allPermissionCodes.length > 0) {
      const components = await this.db.component.findMany({
        where: {
          code: { in: allPermissionCodes },
          isActive: true,
        },
        select: { code: true },
      });
      const found = new Set(components.map((c) => c.code));
      for (const r of rows) {
        if (!r.permissionPresetCode) continue;
        const missing = resolvePresetPermissionCodes(
          r.permissionPresetCode,
        ).filter((c) => !found.has(c));
        if (missing.length > 0) {
          r.errors.push(
            `Missing permission codes in database: ${missing.join(', ')}.`,
          );
        }
      }
    }

    const errorCount = rows.reduce(
      (n, r) => n + (r.errors.length > 0 ? 1 : 0),
      0,
    );
    return { valid: errorCount === 0, errorCount, rows };
  }

  async import(
    body: ImportRolesDto,
    actorId: string,
  ): Promise<ImportRolesResultDto> {
    const validation = await this.validate(body);
    if (!validation.valid) {
      return {
        success: false,
        created: 0,
        ...validation,
        message: 'Import blocked: fix validation errors first.',
      };
    }

    const allCodes = [
      ...new Set(
        validation.rows.flatMap((r) =>
          r.permissionPresetCode
            ? [...resolvePresetPermissionCodes(r.permissionPresetCode)]
            : [],
        ),
      ),
    ];
    const components = await this.db.component.findMany({
      where: { code: { in: allCodes }, isActive: true },
      select: { id: true, code: true, moduleId: true },
    });
    const componentByCode = new Map(components.map((c) => [c.code, c]));

    const now = new Date();
    await this.db.$transaction(async (tx) => {
      for (const r of validation.rows) {
        const created = await tx.role.create({
          data: {
            name: r.name,
            code: r.code,
            description: r.description,
            isActive: true,
            createdBy: actorId,
            updatedBy: actorId,
            updatedAt: now,
          },
        });
        const permCodes = r.permissionPresetCode
          ? resolvePresetPermissionCodes(r.permissionPresetCode)
          : [];
        const rows = permCodes
          .map((code) => componentByCode.get(code))
          .filter((c): c is NonNullable<typeof c> => Boolean(c))
          .map((c) => ({
            roleId: created.id,
            componentId: c.id,
            moduleId: c.moduleId,
            isActive: true,
            createdBy: actorId,
            updatedBy: actorId,
            updatedAt: now,
          }));
        if (rows.length > 0) {
          await tx.rolePermission.createMany({ data: rows });
        }
      }
    });

    return {
      success: true,
      created: validation.rows.length,
      valid: true,
      errorCount: 0,
      rows: validation.rows,
      message: 'Roles imported successfully.',
    };
  }

  private normalizeItems(body: ImportRolesDto): ImportRoleItemDto[] {
    if (!body?.items || !Array.isArray(body.items)) return [];
    return body.items.map((item) => ({
      name: typeof item?.name === 'string' ? item.name : '',
      description:
        typeof item?.description === 'string' ? item.description : undefined,
      permissionPreset:
        typeof item?.permissionPreset === 'string'
          ? item.permissionPreset
          : '',
    }));
  }
}
