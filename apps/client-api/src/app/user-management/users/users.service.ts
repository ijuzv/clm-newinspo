import { Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import type { Prisma } from '@clm/client-database';
import { hashPassword } from 'better-auth/crypto';
import {
  DEFAULT_USER_PASSWORD,
  ROLE_CODES,
  UM_HIDDEN_ROLE_CODES,
  isUmHiddenRoleCode,
} from '../../common/constants.js';
import { WelcomeNotificationService } from '../../welcome-notifications/welcome-notification.service.js';
import { ApiError, newId } from '../common/api-error.js';
import {
  expandAssignments,
  groupAssignments,
  type AssignmentInput,
} from '../common/assignments.js';
import {
  paginated,
  parseListQuery,
  type ListQuery,
} from '../common/list-query.js';
import type { CreateUserDto, UpdateUserDto } from './dto/user-request.dto.js';
import type {
  UserMutationStatusResponseDto,
  UserDetailResponseDto,
  UserListItemResponseDto,
  UserOptionResponseDto,
} from './dto/user-response.dto.js';
import {
  assertAndReserveSeat,
  releaseSeat,
} from '../../tenant-capacity/index.js';
import { syncReportingManagerAssignments } from '../../common/sync-reporting-manager-assignments.js';

function fullName(firstName: string, lastName: string) {
  return `${firstName} ${lastName}`.trim();
}

function normalizeEmployeeId(
  value: string | null | undefined,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed || null;
}

function hasCompleteAssignment(assignments: AssignmentInput[] | undefined) {
  return Boolean(
    assignments?.some(
      (a) => Boolean(a.departmentId?.trim()) && (a.roleIds?.length ?? 0) > 0,
    ),
  );
}

/** Vendors / admin accounts — hide from UM lists and pickers. */
function excludeVendorUsers(): Prisma.UserProfileWhereInput {
  return {
    userAccountType: { not: 'external' },
    NOT: {
      userMappings: {
        some: {
          role: { code: { in: [ROLE_CODES.VENDOR, ROLE_CODES.ADMIN] } },
        },
      },
    },
  };
}

@Injectable()
export class UsersService {
  constructor(
    private readonly db: PrismaService,
    private readonly welcomeNotifications: WelcomeNotificationService,
  ) {}

  async findAll(query: ListQuery) {
    const { page, pageSize, search, sortBy, sortOrder, skip } =
      parseListQuery(query);
    const order = sortOrder as Prisma.SortOrder;
    const departmentId = query.departmentId || undefined;
    const roleId = query.roleId || undefined;
    const isActive =
      query.status === 'active'
        ? true
        : query.status === 'inactive'
          ? false
          : undefined;
    const where: Prisma.UserProfileWhereInput = {
      ...excludeVendorUsers(),
      ...(isActive !== undefined ? { isActive } : {}),
      ...(departmentId || roleId
        ? {
            userMappings: {
              some: {
                ...(departmentId ? { departmentId } : {}),
                ...(roleId ? { roleId } : {}),
                isActive: true,
              },
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { firstName: { contains: search, mode: 'insensitive' } },
              { lastName: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { employeeId: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const orderBy: Prisma.UserProfileOrderByWithRelationInput =
      sortBy === 'name' || sortBy === 'firstName'
        ? { firstName: order }
        : sortBy === 'email'
          ? { email: order }
          : { createdAt: order };

    const [rows, total] = await Promise.all([
      this.db.userProfile.findMany({
        where,
        orderBy,
        skip,
        take: pageSize,
        include: {
          userMappings: {
            include: {
              department: { select: { name: true } },
              role: { select: { name: true } },
            },
          },
        },
      }),
      this.db.userProfile.count({ where }),
    ]);

    const actorIds = [
      ...new Set(
        rows.flatMap((u) =>
          [u.createdBy, u.updatedBy].filter(
            (id): id is string => typeof id === 'string' && id.length > 0,
          ),
        ),
      ),
    ];
    const actors =
      actorIds.length > 0
        ? await this.db.userProfile.findMany({
            where: { id: { in: actorIds } },
            select: { id: true, firstName: true, lastName: true },
          })
        : [];
    const actorNameById = new Map(
      actors.map((a) => [a.id, fullName(a.firstName, a.lastName)]),
    );

    const items = rows.map((u): UserListItemResponseDto => {
      const groupedByDepartment = new Map<string, Set<string>>();
      for (const mapping of u.userMappings) {
        const dept = mapping.department.name;
        const role = mapping.role.name;
        const roleSet = groupedByDepartment.get(dept) ?? new Set<string>();
        roleSet.add(role);
        groupedByDepartment.set(dept, roleSet);
      }

      return {
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        name: fullName(u.firstName, u.lastName),
        employeeId: u.employeeId ?? '',
        email: u.email,
        phone: u.phone ?? '',
        status: u.isActive ? 'active' : 'inactive',
        primaryManagerId: u.primaryManagerId,
        secondaryManagerId: u.secondaryManagerId,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
        createdByName: u.createdBy
          ? (actorNameById.get(u.createdBy) ?? null)
          : null,
        updatedByName: u.updatedBy
          ? (actorNameById.get(u.updatedBy) ?? null)
          : null,
        departmentNames: [
          ...new Set(u.userMappings.map((r) => r.department.name)),
        ],
        roleNames: [...new Set(u.userMappings.map((r) => r.role.name))],
        assignmentGroups: [...groupedByDepartment.entries()].map(
          ([departmentName, roles]) => ({
            departmentName,
            roleNames: [...roles],
          }),
        ),
      };
    });
    return paginated(items, total, page, pageSize);
  }

  async options(query: ListQuery): Promise<UserOptionResponseDto[]> {
    const search = query.search?.trim() ?? '';
    const rows = await this.db.userProfile.findMany({
      where: {
        ...excludeVendorUsers(),
        isActive: query.status === 'inactive' ? false : true,
        ...(search
          ? {
              OR: [
                { firstName: { contains: search, mode: 'insensitive' } },
                { lastName: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      take: 100,
      select: { id: true, firstName: true, lastName: true, email: true },
    });
    return rows.map((r) => ({
      id: r.id,
      label: fullName(r.firstName, r.lastName),
      email: r.email,
    }));
  }

  async findOne(id: string): Promise<UserDetailResponseDto> {
    const user = await this.db.userProfile.findUnique({
      where: { id },
      include: {
        userMappings: {
          include: {
            department: { select: { id: true, name: true } },
            role: { select: { id: true, name: true, code: true } },
          },
        },
      },
    });
    if (!user) throw new ApiError('ENTITY_NOT_FOUND', 'User not found.');
    const assignments = groupAssignments(
      user.userMappings
        .filter((r) => !isUmHiddenRoleCode(r.role.code))
        .map((r) => ({
          departmentId: r.departmentId,
          departmentName: r.department.name,
          roleId: r.roleId,
          roleName: r.role.name,
          effectiveFrom: r.effectiveFrom,
          effectiveTo: r.effectiveTo,
        })),
    );
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      name: fullName(user.firstName, user.lastName),
      employeeId: user.employeeId ?? '',
      email: user.email,
      phone: user.phone ?? '',
      status: user.isActive ? 'active' : 'inactive',
      primaryManagerId: user.primaryManagerId,
      secondaryManagerId: user.secondaryManagerId,
      mustChangePassword: false,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      assignments,
    };
  }

  async create(
    data: CreateUserDto,
    actorId: string,
  ): Promise<UserMutationStatusResponseDto> {
    const existing = await this.db.authUser.findUnique({
      where: { email: data.email },
    });
    if (existing) {
      throw new ApiError('EMAIL_ALREADY_EXISTS', 'Email is already in use.');
    }

    const employeeId = normalizeEmployeeId(data.employeeId) ?? null;
    if (employeeId) {
      const empDup = await this.db.userProfile.findUnique({
        where: { employeeId },
      });
      if (empDup) {
        throw new ApiError(
          'EMPLOYEE_ID_EXISTS',
          'Employee ID is already in use.',
        );
      }
    }

    if (!hasCompleteAssignment(data.assignments)) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'At least one department and role assignment is required.',
      );
    }

    this.assertManagers(data.primaryManagerId, data.secondaryManagerId, null);

    const passwordHash = await hashPassword(DEFAULT_USER_PASSWORD);
    const authId = newId('usr');
    const displayName = fullName(data.firstName, data.lastName);
    let createdProfileId: string | null = null;

    try {
      await this.db.$transaction(async (tx) => {
        await assertAndReserveSeat(tx);
        const profile = await tx.userProfile.create({
          data: {
            firstName: data.firstName,
            lastName: data.lastName,
            employeeId,
            email: data.email,
            phone: data.phone,
            primaryManagerId: data.primaryManagerId ?? null,
            secondaryManagerId: data.secondaryManagerId ?? null,
            isActive: true,
            createdBy: actorId,
            updatedBy: actorId,
            updatedAt: new Date(),
          },
        });
        createdProfileId = profile.id;
        await tx.authUser.create({
          data: {
            id: authId,
            name: displayName,
            email: data.email,
            emailVerified: false,
            updatedAt: new Date(),
          },
        });
        await tx.authAccount.create({
          data: {
            id: newId('acct'),
            accountId: data.email,
            providerId: 'credential',
            userId: authId,
            password: passwordHash,
            updatedAt: new Date(),
          },
        });
        const rows = expandAssignments(profile.id, data.assignments ?? []);
        await tx.userMapping.createMany({
          data: rows.map((row) => ({
            ...row,
            isActive: true,
            createdBy: actorId,
            updatedBy: actorId,
            updatedAt: new Date(),
          })),
        });
        await syncReportingManagerAssignments(tx, {
          actorId,
          previousPrimaryId: null,
          previousSecondaryId: null,
          nextPrimaryId: data.primaryManagerId ?? null,
          nextSecondaryId: data.secondaryManagerId ?? null,
        });
      });
    } catch (e) {
      if (e instanceof Error && e.message === 'DUPLICATE_ASSIGNMENT') {
        throw new ApiError(
          'DUPLICATE_ASSIGNMENT',
          'Duplicate department and role assignment.',
        );
      }
      throw e;
    }

    if (createdProfileId) {
      await this.welcomeNotifications.notifyNewUser({
        profileId: createdProfileId,
        email: data.email,
        firstName: data.firstName,
        lastName: data.lastName,
      });
    }

    return {
      success: true,
      message: 'User created successfully.',
    };
  }

  async update(
    id: string,
    data: UpdateUserDto,
    actorId: string,
  ): Promise<UserMutationStatusResponseDto> {
    const profile = await this.ensureExists(id);
    if (data.email !== undefined && data.email !== profile.email) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Email cannot be changed after the user is created.',
      );
    }

    const nextEmployeeId = normalizeEmployeeId(data.employeeId);
    if (
      nextEmployeeId !== undefined &&
      nextEmployeeId &&
      nextEmployeeId !== profile.employeeId
    ) {
      const empDup = await this.db.userProfile.findFirst({
        where: { employeeId: nextEmployeeId, NOT: { id } },
      });
      if (empDup) {
        throw new ApiError(
          'EMPLOYEE_ID_EXISTS',
          'Employee ID is already in use.',
        );
      }
    }

    if (data.assignments !== undefined && !hasCompleteAssignment(data.assignments)) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'At least one department and role assignment is required.',
      );
    }

    this.assertManagers(
      data.primaryManagerId !== undefined
        ? data.primaryManagerId
        : profile.primaryManagerId,
      data.secondaryManagerId !== undefined
        ? data.secondaryManagerId
        : profile.secondaryManagerId,
      id,
    );

    try {
      await this.db.$transaction(async (tx) => {
        const nextFirst = data.firstName ?? profile.firstName;
        const nextLast = data.lastName ?? profile.lastName;
        const nextActive =
          data.status !== undefined
            ? data.status === 'active'
            : profile.isActive;
        const isInternal = profile.userAccountType !== 'external';

        if (isInternal && !profile.isActive && nextActive) {
          await assertAndReserveSeat(tx);
        } else if (isInternal && profile.isActive && !nextActive) {
          await releaseSeat(tx);
        }

        if (data.firstName !== undefined || data.lastName !== undefined) {
          await tx.authUser.update({
            where: { email: profile.email },
            data: {
              name: fullName(nextFirst, nextLast),
              updatedAt: new Date(),
            },
          });
        }

        const nextPrimary =
          data.primaryManagerId !== undefined
            ? data.primaryManagerId
            : profile.primaryManagerId;
        const nextSecondary =
          data.secondaryManagerId !== undefined
            ? data.secondaryManagerId
            : profile.secondaryManagerId;

        await tx.userProfile.update({
          where: { id },
          data: {
            ...(data.firstName !== undefined
              ? { firstName: data.firstName }
              : {}),
            ...(data.lastName !== undefined ? { lastName: data.lastName } : {}),
            ...(nextEmployeeId !== undefined
              ? { employeeId: nextEmployeeId }
              : {}),
            ...(data.phone !== undefined ? { phone: data.phone } : {}),
            ...(data.primaryManagerId !== undefined
              ? { primaryManagerId: data.primaryManagerId }
              : {}),
            ...(data.secondaryManagerId !== undefined
              ? { secondaryManagerId: data.secondaryManagerId }
              : {}),
            ...(data.status !== undefined
              ? { isActive: data.status === 'active' }
              : {}),
            updatedBy: actorId,
            updatedAt: new Date(),
          },
        });

        if (
          data.primaryManagerId !== undefined ||
          data.secondaryManagerId !== undefined
        ) {
          await syncReportingManagerAssignments(tx, {
            actorId,
            previousPrimaryId: profile.primaryManagerId,
            previousSecondaryId: profile.secondaryManagerId,
            nextPrimaryId: nextPrimary,
            nextSecondaryId: nextSecondary,
          });
        }

        if (data.assignments !== undefined) {
          await tx.userMapping.deleteMany({
            where: {
              userId: id,
              role: { code: { notIn: [...UM_HIDDEN_ROLE_CODES] } },
            },
          });
          const rows = expandAssignments(id, data.assignments);
          const mappingActive =
            data.status !== undefined
              ? data.status === 'active'
              : profile.isActive;
          await tx.userMapping.createMany({
            data: rows.map((row) => ({
              ...row,
              isActive: mappingActive,
              createdBy: actorId,
              updatedBy: actorId,
              updatedAt: new Date(),
            })),
          });
        } else if (data.status !== undefined) {
          await tx.userMapping.updateMany({
            where: { userId: id },
            data: {
              isActive: data.status === 'active',
              updatedBy: actorId,
              updatedAt: new Date(),
            },
          });
        }
      });
    } catch (e) {
      if (e instanceof Error && e.message === 'DUPLICATE_ASSIGNMENT') {
        throw new ApiError(
          'DUPLICATE_ASSIGNMENT',
          'Duplicate department and role assignment.',
        );
      }
      throw e;
    }
    return { success: true, message: 'User updated successfully.' };
  }

  private assertManagers(
    primary: string | null | undefined,
    secondary: string | null | undefined,
    selfId: string | null,
  ) {
    if (selfId && (primary === selfId || secondary === selfId)) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'A user cannot be their own manager.',
      );
    }
  }

  private async ensureExists(id: string) {
    const row = await this.db.userProfile.findUnique({ where: { id } });
    if (!row) throw new ApiError('ENTITY_NOT_FOUND', 'User not found.');
    return row;
  }
}
