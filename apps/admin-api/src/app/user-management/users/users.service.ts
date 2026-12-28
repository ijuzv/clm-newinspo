import { Injectable } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { hashPassword } from 'better-auth/crypto';
import { DEFAULT_USER_PASSWORD, ROLE_CODES } from '../../common/constants.js';
import { ApiError, newId } from '../../common/api-error.js';
import type {
  CreateUserDto,
  ListUsersQuery,
  UpdateUserDto,
} from './users.dto.js';

@Injectable()
export class UsersService {
  constructor(private readonly db: AdminPrismaService) {}

  async findAll(query: ListUsersQuery = {}) {
    const status = query.status ?? 'all';
    const users = await this.db.userProfile.findMany({
      where: {
        // Hide guest-role users from UM lists
        NOT: {
          userMappings: {
            some: {
              isActive: true,
              role: { code: ROLE_CODES.GUEST },
            },
          },
        },
        ...(status === 'active'
          ? { isActive: true }
          : status === 'inactive'
            ? { isActive: false }
            : {}),
        ...(query.search
          ? {
              OR: [
                {
                  email: { contains: query.search, mode: 'insensitive' },
                },
                {
                  firstName: { contains: query.search, mode: 'insensitive' },
                },
                {
                  lastName: { contains: query.search, mode: 'insensitive' },
                },
              ],
            }
          : {}),
        ...(query.roleCode
          ? {
              userMappings: {
                some: {
                  isActive: true,
                  role: { code: query.roleCode },
                },
              },
            }
          : {}),
      },
      include: {
        userMappings: {
          where: { isActive: true },
          include: { role: true },
        },
      },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });

    return users.map((u) => this.toDto(u));
  }

  async findOne(id: string) {
    const user = await this.db.userProfile.findUnique({
      where: { id },
      include: {
        userMappings: {
          where: { isActive: true },
          include: { role: true },
        },
      },
    });
    if (!user) throw new ApiError('ENTITY_NOT_FOUND', 'User not found.');
    return this.toDto(user);
  }

  async create(data: CreateUserDto, actorId: string) {
    const email = data.email.trim().toLowerCase();
    const firstName = data.firstName.trim();
    const lastName = data.lastName.trim();
    if (!email || !firstName || !lastName) {
      throw new ApiError('VALIDATION_ERROR', 'Name and email are required.');
    }
    if (!data.roleIds?.length) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'At least one role is required.',
      );
    }

    const existingAuth = await this.db.authUser.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });
    if (existingAuth) {
      throw new ApiError('EMAIL_ALREADY_EXISTS', 'Email already exists.');
    }

    const roles = await this.db.role.findMany({
      where: { id: { in: data.roleIds }, isActive: true },
    });
    if (roles.length !== data.roleIds.length) {
      throw new ApiError('VALIDATION_ERROR', 'One or more roles are invalid.');
    }
    if (roles.some((r) => r.code === ROLE_CODES.GUEST)) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Guest role cannot be assigned from User Management.',
      );
    }

    const passwordHash = await hashPassword(DEFAULT_USER_PASSWORD);
    const authId = newId('usr');

    await this.db.$transaction(async (tx) => {
      const profile = await tx.userProfile.create({
        data: {
          firstName,
          lastName,
          email,
          phone: data.phone ?? null,
          createdBy: actorId,
          updatedBy: actorId,
        },
      });

      await tx.authUser.create({
        data: {
          id: authId,
          name: `${firstName} ${lastName}`.trim(),
          email,
          emailVerified: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });

      await tx.authAccount.create({
        data: {
          id: newId('acct'),
          accountId: email,
          providerId: 'credential',
          userId: authId,
          password: passwordHash,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });

      await tx.userMapping.createMany({
        data: data.roleIds.map((roleId) => ({
          userId: profile.id,
          roleId,
          createdBy: actorId,
          updatedBy: actorId,
        })),
      });
    });

    return {
      success: true,
      message: 'User created successfully.',
      temporaryPassword: DEFAULT_USER_PASSWORD,
    };
  }

  async update(id: string, data: UpdateUserDto, actorId: string) {
    const existing = await this.db.userProfile.findUnique({ where: { id } });
    if (!existing) throw new ApiError('ENTITY_NOT_FOUND', 'User not found.');

    if (data.roleIds) {
      if (data.roleIds.length === 0) {
        throw new ApiError(
          'VALIDATION_ERROR',
          'At least one role is required.',
        );
      }
      const roles = await this.db.role.findMany({
        where: { id: { in: data.roleIds }, isActive: true },
      });
      if (roles.length !== data.roleIds.length) {
        throw new ApiError('VALIDATION_ERROR', 'One or more roles are invalid.');
      }
      if (roles.some((r) => r.code === ROLE_CODES.GUEST)) {
        throw new ApiError(
          'VALIDATION_ERROR',
          'Guest role cannot be assigned from User Management.',
        );
      }
    }

    const firstName = data.firstName?.trim();
    const lastName = data.lastName?.trim();
    const isActive =
      data.status === 'active'
        ? true
        : data.status === 'inactive'
          ? false
          : undefined;

    await this.db.$transaction(async (tx) => {
      await tx.userProfile.update({
        where: { id },
        data: {
          ...(firstName !== undefined ? { firstName } : {}),
          ...(lastName !== undefined ? { lastName } : {}),
          ...(data.phone !== undefined ? { phone: data.phone } : {}),
          ...(isActive !== undefined ? { isActive } : {}),
          updatedBy: actorId,
        },
      });

      if (firstName !== undefined || lastName !== undefined) {
        await tx.authUser.updateMany({
          where: { email: existing.email },
          data: {
            name: `${firstName ?? existing.firstName} ${lastName ?? existing.lastName}`.trim(),
          },
        });
      }

      if (data.roleIds) {
        await tx.userMapping.deleteMany({ where: { userId: id } });
        await tx.userMapping.createMany({
          data: data.roleIds.map((roleId) => ({
            userId: id,
            roleId,
            createdBy: actorId,
            updatedBy: actorId,
          })),
        });
      } else if (isActive !== undefined) {
        await tx.userMapping.updateMany({
          where: { userId: id },
          data: { isActive, updatedBy: actorId },
        });
      }
    });

    return { success: true, message: 'User updated successfully.' };
  }

  private toDto(user: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    isActive: boolean;
    avatarUrl: string | null;
    userMappings: Array<{
      id: string;
      roleId: string;
      role: { code: string; name: string };
    }>;
  }) {
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      isActive: user.isActive,
      avatarUrl: user.avatarUrl,
      roles: user.userMappings.map((m) => ({
        mappingId: m.id,
        roleId: m.roleId,
        code: m.role.code,
        name: m.role.name,
      })),
    };
  }
}
