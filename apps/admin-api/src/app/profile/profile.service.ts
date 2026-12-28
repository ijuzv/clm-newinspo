import { Inject, Injectable } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ROLE_CODES } from '../common/constants.js';
import { ApiError } from '../common/api-error.js';
import type {
  ProfileNavFeatureResponseDto,
  ProfileNavModuleResponseDto,
  ProfileResponseDto,
  UpdateProfileDto,
} from './profile.dto.js';

type NavPermissionRow = {
  module: {
    id: string;
    name: string;
    code: string;
    isActive: boolean;
    order: number;
    pageUrl: string | null;
    logoUrl: string | null;
    feature: {
      id: string;
      name: string;
      code: string;
      isActive: boolean;
      order: number;
    } | null;
  };
  component: { code: string; isActive: boolean };
};

const ORPHAN_FEATURE = {
  id: '_ungrouped',
  name: 'Modules',
  code: '_ungrouped',
  order: Number.MAX_SAFE_INTEGER,
} as const;

export function buildNavigation(
  rows: NavPermissionRow[],
): ProfileNavFeatureResponseDto[] {
  const features = new Map<
    string,
    Omit<ProfileNavFeatureResponseDto, 'modules'> & {
      moduleIds: Set<string>;
      order: number;
      modules: (ProfileNavModuleResponseDto & { order: number })[];
    }
  >();

  for (const row of rows) {
    if (!row.component.isActive || !row.module.isActive) continue;
    const feature =
      row.module.feature?.isActive === true
        ? row.module.feature
        : row.module.feature === null
          ? ORPHAN_FEATURE
          : null;
    if (!feature) continue;

    let group = features.get(feature.id);
    if (!group) {
      group = {
        id: feature.id,
        name: feature.name,
        code: feature.code,
        order: feature.order,
        modules: [],
        moduleIds: new Set(),
      };
      features.set(feature.id, group);
    }
    if (group.moduleIds.has(row.module.id)) continue;
    group.moduleIds.add(row.module.id);
    group.modules.push({
      id: row.module.id,
      name: row.module.name,
      code: row.module.code,
      pageUrl: row.module.pageUrl,
      logoUrl: row.module.logoUrl,
      order: row.module.order,
    });
  }

  return [...features.values()]
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
    .map(({ moduleIds: _ids, order: _order, modules, ...feature }) => ({
      ...feature,
      modules: modules
        .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
        .map(({ order: _moduleOrder, ...mod }) => mod),
    }));
}

@Injectable()
export class ProfileService {
  constructor(
    @Inject(AdminPrismaService) private readonly db: AdminPrismaService,
  ) {}

  async getProfile(session: UserSession): Promise<ProfileResponseDto> {
    const email = session.user.email?.trim().toLowerCase();
    if (!email) {
      throw new ApiError('VALIDATION_ERROR', 'Session user email is required.');
    }

    const profile = await this.db.userProfile.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });
    if (!profile) {
      throw new ApiError('ENTITY_NOT_FOUND', 'User profile not found.');
    }

    const mappings = await this.db.userMapping.findMany({
      where: { userId: profile.id, isActive: true },
      include: { role: true },
      orderBy: { effectiveFrom: 'asc' },
    });

    const isAdmin = mappings.some(
      (m) => m.role.code === ROLE_CODES.SUPER_ADMIN,
    );

    let permissionRows: NavPermissionRow[];
    let permissions: string[];

    if (isAdmin) {
      const components = await this.db.component.findMany({
        where: { isActive: true },
        include: {
          module: {
            include: { feature: true },
          },
        },
      });
      // Tenant Workspace is guest-only — keep codes for API bypass, hide from nav.
      permissions = components.map((c) => c.code).sort();
      permissionRows = components
        .filter((c) => c.module.feature?.code !== 'tenant_workspace')
        .map((c) => ({
          module: c.module,
          component: { code: c.code, isActive: c.isActive },
        }));
    } else {
      const roleIds = mappings.map((m) => m.roleId);
      const rolePermissions =
        roleIds.length === 0
          ? []
          : await this.db.rolePermission.findMany({
              where: { roleId: { in: roleIds }, isActive: true },
              include: {
                component: true,
                module: { include: { feature: true } },
              },
            });
      permissionRows = rolePermissions.map((rp) => ({
        module: rp.module,
        component: {
          code: rp.component.code,
          isActive: rp.component.isActive,
        },
      }));
      permissions = [
        ...new Set(
          rolePermissions
            .filter((rp) => rp.component.isActive)
            .map((rp) => rp.component.code),
        ),
      ].sort();
    }

    return {
      profile: {
        id: profile.id,
        firstName: profile.firstName,
        lastName: profile.lastName,
        email: profile.email,
        phone: profile.phone,
        avatarUrl: profile.avatarUrl,
        isActive: profile.isActive,
      },
      assignments: mappings.map((m) => ({
        mappingId: m.id,
        roleId: m.roleId,
        roleCode: m.role.code,
        roleName: m.role.name,
        effectiveFrom: m.effectiveFrom.toISOString().slice(0, 10),
        effectiveTo: m.effectiveTo
          ? m.effectiveTo.toISOString().slice(0, 10)
          : null,
      })),
      permissions,
      navigation: buildNavigation(permissionRows),
    };
  }

  async updateProfile(
    session: UserSession,
    data: UpdateProfileDto,
  ): Promise<ProfileResponseDto> {
    const email = session.user.email?.trim().toLowerCase();
    if (!email) {
      throw new ApiError('VALIDATION_ERROR', 'Session user email is required.');
    }

    const profile = await this.db.userProfile.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });
    if (!profile) {
      throw new ApiError('ENTITY_NOT_FOUND', 'User profile not found.');
    }

    const firstName = data.firstName?.trim();
    const lastName = data.lastName?.trim();
    if (firstName !== undefined && !firstName) {
      throw new ApiError('VALIDATION_ERROR', 'First name is required.');
    }
    if (lastName !== undefined && !lastName) {
      throw new ApiError('VALIDATION_ERROR', 'Last name is required.');
    }

    await this.db.$transaction(async (tx) => {
      await tx.userProfile.update({
        where: { id: profile.id },
        data: {
          ...(firstName !== undefined ? { firstName } : {}),
          ...(lastName !== undefined ? { lastName } : {}),
          ...(data.phone !== undefined ? { phone: data.phone } : {}),
          ...(data.avatarUrl !== undefined
            ? { avatarUrl: data.avatarUrl }
            : {}),
          updatedBy: profile.id,
        },
      });

      if (firstName !== undefined || lastName !== undefined) {
        const name = `${firstName ?? profile.firstName} ${lastName ?? profile.lastName}`.trim();
        await tx.authUser.updateMany({
          where: { email: profile.email },
          data: { name },
        });
      }
    });

    return this.getProfile(session);
  }
}
