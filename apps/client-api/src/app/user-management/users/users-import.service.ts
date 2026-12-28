import { Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { hashPassword } from 'better-auth/crypto';
import {
  DEFAULT_USER_PASSWORD,
  isUmHiddenRoleCode,
  SELECTABLE_DEPARTMENT,
} from '../../common/constants.js';
import { WelcomeNotificationService } from '../../welcome-notifications/welcome-notification.service.js';
import { assertAndReserveSeat } from '../../tenant-capacity/index.js';
import { ApiError, newId } from '../common/api-error.js';
import { expandAssignments } from '../common/assignments.js';
import type {
  ImportUserRowResultDto,
  ImportUserSheetRowDto,
  ImportUsersDto,
  ImportUsersResultDto,
  ImportUsersValidateResponseDto,
} from './dto/user-import.dto.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_ROLES = 5;

function fullName(firstName: string, lastName: string) {
  return `${firstName} ${lastName}`.trim();
}

function normalizeEmployeeId(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed || undefined;
}

@Injectable()
export class UsersImportService {
  constructor(
    private readonly db: PrismaService,
    private readonly welcomeNotifications: WelcomeNotificationService,
  ) {}

  async validate(
    body: ImportUsersDto,
  ): Promise<ImportUsersValidateResponseDto> {
    const items = this.normalizeItems(body);
    if (items.length === 0) {
      throw new ApiError('VALIDATION_ERROR', 'At least one user row is required.');
    }

    const rows: ImportUserRowResultDto[] = items.map((item, index) => {
      const row = index + 2;
      const firstName = item.firstName.trim();
      const lastName = item.lastName.trim();
      const email = item.email.trim().toLowerCase();
      const phone = item.phone.trim();
      const employeeId = normalizeEmployeeId(item.employeeId);
      const departmentCode = item.departmentCode.trim().toLowerCase();
      const roleCodes = [
        ...new Set(
          item.roleCodes
            .map((c) => c.trim().toLowerCase())
            .filter(Boolean)
            .slice(0, MAX_ROLES),
        ),
      ];
      const primaryManagerEmail =
        item.primaryManagerEmail?.trim().toLowerCase() || undefined;
      const secondaryManagerEmail =
        item.secondaryManagerEmail?.trim().toLowerCase() || undefined;
      const errors: string[] = [];

      if (!firstName) errors.push('First name is required.');
      if (!lastName) errors.push('Last name is required.');
      if (!email) errors.push('Email is required.');
      else if (!EMAIL_RE.test(email)) errors.push('Email is invalid.');
      if (!departmentCode) errors.push('Department is required.');
      if (roleCodes.length === 0) {
        errors.push('At least one role is required.');
      }
      if (item.roleCodes.filter((c) => c.trim()).length > MAX_ROLES) {
        errors.push(`At most ${MAX_ROLES} roles are allowed per row.`);
      }

      const rawRoles = item.roleCodes
        .map((c) => c.trim().toLowerCase())
        .filter(Boolean);
      if (rawRoles.length !== new Set(rawRoles).size) {
        errors.push('Duplicate roles in the same row.');
      }

      if (
        primaryManagerEmail &&
        secondaryManagerEmail &&
        primaryManagerEmail === secondaryManagerEmail
      ) {
        errors.push('Primary and secondary manager must be different.');
      }
      if (primaryManagerEmail && primaryManagerEmail === email) {
        errors.push('A user cannot be their own primary manager.');
      }
      if (secondaryManagerEmail && secondaryManagerEmail === email) {
        errors.push('A user cannot be their own secondary manager.');
      }
      if (primaryManagerEmail && !EMAIL_RE.test(primaryManagerEmail)) {
        errors.push('Primary manager email is invalid.');
      }
      if (secondaryManagerEmail && !EMAIL_RE.test(secondaryManagerEmail)) {
        errors.push('Secondary manager email is invalid.');
      }

      return {
        row,
        firstName,
        lastName,
        email,
        phone,
        employeeId,
        departmentCode,
        roleCodes,
        primaryManagerEmail,
        secondaryManagerEmail,
        errors,
      };
    });

    // Same email: consistent identity + no duplicate department
    const byEmail = new Map<string, ImportUserRowResultDto[]>();
    for (const r of rows) {
      if (!r.email) continue;
      const list = byEmail.get(r.email) ?? [];
      list.push(r);
      byEmail.set(r.email, list);
    }
    for (const [, list] of byEmail) {
      const first = list[0];
      const deptSeen = new Map<string, number>();
      for (const r of list) {
        if (
          r.firstName !== first.firstName ||
          r.lastName !== first.lastName ||
          r.phone !== first.phone ||
          (r.employeeId ?? '') !== (first.employeeId ?? '') ||
          (r.primaryManagerEmail ?? '') !==
            (first.primaryManagerEmail ?? '') ||
          (r.secondaryManagerEmail ?? '') !==
            (first.secondaryManagerEmail ?? '')
        ) {
          r.errors.push(
            'Rows with the same email must share the same name, phone, employee ID, and managers.',
          );
        }
        if (r.departmentCode) {
          const prev = deptSeen.get(r.departmentCode);
          if (prev !== undefined) {
            r.errors.push(
              `Department "${r.departmentCode}" is already selected for this user. Please select another department.`,
            );
          } else {
            deptSeen.set(r.departmentCode, r.row);
          }
        }
      }
    }

    // Duplicate employee IDs across different emails in file
    const empToEmail = new Map<string, string>();
    for (const r of rows) {
      if (!r.employeeId) continue;
      const other = empToEmail.get(r.employeeId);
      if (other && other !== r.email) {
        r.errors.push(`Employee ID "${r.employeeId}" is used by another row.`);
      } else {
        empToEmail.set(r.employeeId, r.email);
      }
    }

    const emails = [...byEmail.keys()];
    const employeeIds = [
      ...new Set(rows.map((r) => r.employeeId).filter(Boolean) as string[]),
    ];

    const managerEmails = [
      ...new Set(
        rows
          .flatMap((r) => [r.primaryManagerEmail, r.secondaryManagerEmail])
          .filter(Boolean) as string[],
      ),
    ];

    const [existingEmails, existingEmployees, departments, roles, managers] =
      await Promise.all([
        emails.length
          ? this.db.authUser.findMany({
              where: {
                OR: emails.map((email) => ({
                  email: { equals: email, mode: 'insensitive' as const },
                })),
              },
              select: { email: true },
            })
          : Promise.resolve([]),
        employeeIds.length
          ? this.db.userProfile.findMany({
              where: { employeeId: { in: employeeIds } },
              select: { employeeId: true },
            })
          : Promise.resolve([]),
        this.db.department.findMany({
          where: { isActive: true, ...SELECTABLE_DEPARTMENT },
          select: { id: true, code: true, name: true },
        }),
        this.db.role.findMany({
          where: { isActive: true },
          select: { id: true, code: true, name: true },
        }),
        managerEmails.length
          ? this.db.userProfile.findMany({
              where: {
                isActive: true,
                OR: managerEmails.map((email) => ({
                  email: { equals: email, mode: 'insensitive' as const },
                })),
              },
              select: { id: true, email: true },
            })
          : Promise.resolve([]),
      ]);

    const emailExists = new Set(
      existingEmails.map((e) => e.email.toLowerCase()),
    );
    const empExists = new Set(
      existingEmployees
        .map((e) => e.employeeId)
        .filter((id): id is string => Boolean(id)),
    );

    const deptByKey = new Map<string, { id: string; code: string }>();
    for (const d of departments) {
      deptByKey.set(d.code.toLowerCase(), { id: d.id, code: d.code });
      deptByKey.set(d.name.toLowerCase(), { id: d.id, code: d.code });
    }
    const roleByKey = new Map<string, { id: string; code: string }>();
    for (const r of roles) {
      roleByKey.set(r.code.toLowerCase(), { id: r.id, code: r.code });
      roleByKey.set(r.name.toLowerCase(), { id: r.id, code: r.code });
    }
    const managerByEmail = new Map(
      managers.map((m) => [m.email.toLowerCase(), m.id]),
    );

    for (const r of rows) {
      if (r.email && emailExists.has(r.email)) {
        r.errors.push('Email already exists.');
      }
      if (r.employeeId && empExists.has(r.employeeId)) {
        r.errors.push(`Employee ID "${r.employeeId}" already exists.`);
      }

      if (r.departmentCode) {
        const dept = deptByKey.get(r.departmentCode.toLowerCase());
        if (!dept) {
          r.errors.push(
            `Department "${r.departmentCode}" was not found or is inactive.`,
          );
        } else {
          r.departmentCode = dept.code;
        }
      }

      const resolvedRoles: string[] = [];
      for (const key of r.roleCodes) {
        const role = roleByKey.get(key.toLowerCase());
        if (!role) {
          r.errors.push(`Role "${key}" was not found or is inactive.`);
        } else if (isUmHiddenRoleCode(role.code)) {
          r.errors.push(`Role "${key}" cannot be assigned.`);
        } else if (!resolvedRoles.includes(role.code)) {
          resolvedRoles.push(role.code);
        }
      }
      r.roleCodes = resolvedRoles;

      if (r.primaryManagerEmail && !managerByEmail.has(r.primaryManagerEmail)) {
        r.errors.push(
          `Primary manager "${r.primaryManagerEmail}" was not found or is inactive.`,
        );
      }
      if (
        r.secondaryManagerEmail &&
        !managerByEmail.has(r.secondaryManagerEmail)
      ) {
        r.errors.push(
          `Secondary manager "${r.secondaryManagerEmail}" was not found or is inactive.`,
        );
      }
    }

    // Re-check duplicate departments after name→code resolution
    const byEmailAfter = new Map<string, ImportUserRowResultDto[]>();
    for (const r of rows) {
      if (!r.email) continue;
      const list = byEmailAfter.get(r.email) ?? [];
      list.push(r);
      byEmailAfter.set(r.email, list);
    }
    for (const [, list] of byEmailAfter) {
      const seen = new Map<string, number>();
      for (const r of list) {
        if (!r.departmentCode) continue;
        const prev = seen.get(r.departmentCode);
        if (prev !== undefined && prev !== r.row) {
          if (
            !r.errors.some((e) =>
              e.includes('already selected for this user'),
            )
          ) {
            r.errors.push(
              `Department "${r.departmentCode}" is already selected for this user. Please select another department.`,
            );
          }
        } else {
          seen.set(r.departmentCode, r.row);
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
    body: ImportUsersDto,
    actorId: string,
  ): Promise<ImportUsersResultDto> {
    const validation = await this.validate(body);
    if (!validation.valid) {
      return {
        success: false,
        created: 0,
        ...validation,
        message: 'Import blocked: fix validation errors first.',
      };
    }

    const departments = await this.db.department.findMany({
      where: {
        code: {
          in: [
            ...new Set(
              validation.rows.map((r) => r.departmentCode).filter(Boolean),
            ),
          ],
        },
        isActive: true,
        ...SELECTABLE_DEPARTMENT,
      },
      select: { id: true, code: true },
    });
    const roles = await this.db.role.findMany({
      where: {
        code: {
          in: [...new Set(validation.rows.flatMap((r) => r.roleCodes))],
        },
        isActive: true,
      },
      select: { id: true, code: true },
    });
    const deptByCode = new Map(departments.map((d) => [d.code, d.id]));
    const roleByCode = new Map(roles.map((r) => [r.code, r.id]));

    const managerEmails = [
      ...new Set(
        validation.rows
          .flatMap((r) => [r.primaryManagerEmail, r.secondaryManagerEmail])
          .filter(Boolean) as string[],
      ),
    ];
    const managerProfiles =
      managerEmails.length > 0
        ? await this.db.userProfile.findMany({
            where: {
              isActive: true,
              OR: managerEmails.map((email) => ({
                email: { equals: email, mode: 'insensitive' as const },
              })),
            },
            select: { id: true, email: true },
          })
        : [];
    const managerByEmail = new Map(
      managerProfiles.map((m) => [m.email.toLowerCase(), m.id]),
    );

    type Grouped = {
      firstName: string;
      lastName: string;
      email: string;
      phone: string;
      employeeId?: string;
      primaryManagerId: string | null;
      secondaryManagerId: string | null;
      assignments: { departmentId: string; roleIds: string[] }[];
    };

    const grouped = new Map<string, Grouped>();
    for (const r of validation.rows) {
      let g = grouped.get(r.email);
      if (!g) {
        g = {
          firstName: r.firstName,
          lastName: r.lastName,
          email: r.email,
          phone: r.phone,
          employeeId: r.employeeId,
          primaryManagerId: r.primaryManagerEmail
            ? (managerByEmail.get(r.primaryManagerEmail) ?? null)
            : null,
          secondaryManagerId: r.secondaryManagerEmail
            ? (managerByEmail.get(r.secondaryManagerEmail) ?? null)
            : null,
          assignments: [],
        };
        grouped.set(r.email, g);
      }
      const departmentId = deptByCode.get(r.departmentCode);
      const roleIds = r.roleCodes
        .map((c) => roleByCode.get(c))
        .filter((id): id is string => Boolean(id));
      if (departmentId && roleIds.length > 0) {
        g.assignments.push({ departmentId, roleIds });
      }
    }

    const passwordHash = await hashPassword(DEFAULT_USER_PASSWORD);
    const createdIds: {
      profileId: string;
      email: string;
      firstName: string;
      lastName: string;
    }[] = [];
    const now = new Date();

    await this.db.$transaction(async (tx) => {
      for (const user of grouped.values()) {
        await assertAndReserveSeat(tx);
        const authId = newId('usr');
        const profile = await tx.userProfile.create({
          data: {
            firstName: user.firstName,
            lastName: user.lastName,
            employeeId: user.employeeId ?? null,
            email: user.email,
            phone: user.phone,
            primaryManagerId: user.primaryManagerId,
            secondaryManagerId: user.secondaryManagerId,
            isActive: true,
            createdBy: actorId,
            updatedBy: actorId,
            updatedAt: now,
          },
        });
        await tx.authUser.create({
          data: {
            id: authId,
            name: fullName(user.firstName, user.lastName),
            email: user.email,
            emailVerified: false,
            updatedAt: now,
          },
        });
        await tx.authAccount.create({
          data: {
            id: newId('acct'),
            accountId: user.email,
            providerId: 'credential',
            userId: authId,
            password: passwordHash,
            updatedAt: now,
          },
        });
        const mappingRows = expandAssignments(profile.id, user.assignments);
        await tx.userMapping.createMany({
          data: mappingRows.map((row) => ({
            ...row,
            isActive: true,
            createdBy: actorId,
            updatedBy: actorId,
            updatedAt: now,
          })),
        });
        createdIds.push({
          profileId: profile.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
        });
      }
    });

    for (const u of createdIds) {
      await this.welcomeNotifications.notifyNewUser({
        profileId: u.profileId,
        email: u.email,
        firstName: u.firstName,
        lastName: u.lastName,
      });
    }

    return {
      success: true,
      created: createdIds.length,
      valid: true,
      errorCount: 0,
      rows: validation.rows,
      message: 'Users imported successfully.',
    };
  }

  private normalizeItems(body: ImportUsersDto): ImportUserSheetRowDto[] {
    if (!body?.items || !Array.isArray(body.items)) return [];
    return body.items.map((item) => ({
      firstName: typeof item?.firstName === 'string' ? item.firstName : '',
      lastName: typeof item?.lastName === 'string' ? item.lastName : '',
      email: typeof item?.email === 'string' ? item.email : '',
      phone: typeof item?.phone === 'string' ? item.phone : '',
      employeeId:
        typeof item?.employeeId === 'string' ? item.employeeId : undefined,
      departmentCode:
        typeof item?.departmentCode === 'string' ? item.departmentCode : '',
      roleCodes: Array.isArray(item?.roleCodes)
        ? item.roleCodes.map((c) => (typeof c === 'string' ? c : ''))
        : [],
      primaryManagerEmail:
        typeof item?.primaryManagerEmail === 'string'
          ? item.primaryManagerEmail
          : undefined,
      secondaryManagerEmail:
        typeof item?.secondaryManagerEmail === 'string'
          ? item.secondaryManagerEmail
          : undefined,
    }));
  }
}
