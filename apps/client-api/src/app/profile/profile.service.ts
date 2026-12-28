import { Injectable } from '@nestjs/common';
import { hashPassword, verifyPassword } from 'better-auth/crypto';
import { Prisma, PrismaService } from '@clm/client-database';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import {
  createPresignedUploadUrl,
  tryPresignedDownloadUrl,
} from '../common/s3-presign.helper.js';
import {
  DELEGATE_USER_TYPE,
  PROFILE_DELEGATION,
  ROLE_CODES,
  type DelegateUserType,
  isDelegateUserType,
} from '../common/constants.js';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { clearDelegateRoleIfOrphaned } from '../common/clear-delegate-role-if-orphaned.js';
import {
  ATTACHMENT_KIND,
  ATTACHMENT_SOURCE_USER_PROFILE,
  clearUserProfileAvatar,
  replaceUserProfileAvatar,
} from '../form-submissions/file-attachments.helper.js';
import { ApiError } from '../user-management/common/api-error.js';
import { loadCapacityForProfile } from '../tenant-capacity/index.js';
import {
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SECONDARY_COLOR,
  resolveBrandColor,
} from '../configurations/brand-colors.js';
import { DelegateNotificationService } from '../delegate-notifications/delegate-notification.service.js';
import { ScheduledJobsService } from '../scheduled-jobs/scheduled-jobs.service.js';
import {
  isStrongPassword,
  PASSWORD_COMPLEXITY_MESSAGE,
} from './password-policy.js';
import type {
  ChangePasswordDto,
  PresignProfileUploadDto,
  PresignProfileUploadResponseDto,
  ProfileDetailsResponseDto,
  ProfileNavFeatureResponseDto,
  ProfileNavModuleResponseDto,
  ProfileResponseDto,
  UpdateProfileDto,
} from './dto/index.js';

type Tx = Prisma.TransactionClient;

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

const VENDOR_PROPOSAL_GATED_PERMISSIONS = new Set<string>([
  PERMISSIONS.VIEW_PROPOSALS_PAGE,
  PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST,
  PERMISSIONS.CREATE_PROPOSAL_SUBMISSION,
  PERMISSIONS.EDIT_PROPOSAL_SUBMISSION,
  PERMISSIONS.SUBMIT_PROPOSAL_SUBMISSION,
]);

/** Strip vendor proposal nav until the org has at least one active proposal row. */
export function applyVendorProposalPermissionGate(
  rows: NavPermissionRow[],
  input: { isVendor: boolean; hasProposal: boolean },
): NavPermissionRow[] {
  if (!input.isVendor || input.hasProposal) {
    return rows;
  }
  return rows.filter(
    (row) => !VENDOR_PROPOSAL_GATED_PERMISSIONS.has(row.component.code),
  );
}

function excludeVendorUsers(): Prisma.UserProfileWhereInput {
  return {
    userAccountType: { not: 'external' },
    NOT: {
      userMappings: { some: { role: { code: ROLE_CODES.VENDOR } } },
    },
  };
}

/**
 * Build feature → module nav tree from granted role permissions.
 *
 * @param rows Role-permission rows with module + feature included.
 * @returns Features with nested modules the user can access.
 */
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

function managerDisplayName(
  manager: { firstName: string; lastName: string } | null | undefined,
): string | null {
  if (!manager) return null;
  const name = `${manager.firstName} ${manager.lastName}`.trim();
  return name || null;
}

function dateOnlyIso(value: Date | null | undefined): string | null {
  if (!value) return null;
  return value.toISOString().slice(0, 10);
}

@Injectable()
export class ProfileService {
  constructor(
    private readonly db: PrismaService,
    private readonly delegateNotifications: DelegateNotificationService,
    private readonly scheduledJobActionSync: ScheduledJobsService,
  ) {}

  /**
   * Load the signed-in user's profile, assignments, permissions, and nav tree.
   *
   * @param session Better Auth session.
   * @returns Profile envelope for the SPA shell.
   */
  async getProfile(session: UserSession): Promise<ProfileResponseDto> {
    const email = session.user.email?.trim().toLowerCase();
    if (!email) {
      throw new ApiError('VALIDATION_ERROR', 'Session user email is required.');
    }

    const profile = await this.db.userProfile.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      include: {
        primaryManager: { select: { firstName: true, lastName: true } },
        secondaryManager: { select: { firstName: true, lastName: true } },
        delegateMappingsOwned: {
          take: 1,
          orderBy: { updatedAt: 'desc' },
          include: {
            delegateUser: { select: { firstName: true, lastName: true } },
          },
        },
        userMappings: {
          where: { isActive: true },
          include: {
            department: { select: { id: true, name: true } },
            role: { select: { id: true, name: true, code: true } },
          },
        },
      },
    });
    if (!profile) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Profile not found.');
    }

    const roleIds = [
      ...new Set(profile.userMappings.map((mapping) => mapping.roleId)),
    ];
    const isAdmin = profile.userMappings.some(
      (mapping) => mapping.role.code === ROLE_CODES.ADMIN,
    );

    const rolePermissions =
      roleIds.length === 0
        ? []
        : await this.db.rolePermission.findMany({
            where: { roleId: { in: roleIds }, isActive: true },
            include: {
              component: {
                select: { id: true, code: true, name: true, isActive: true },
              },
              module: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  isActive: true,
                  order: true,
                  pageUrl: true,
                  logoUrl: true,
                  feature: {
                    select: {
                      id: true,
                      code: true,
                      name: true,
                      isActive: true,
                      order: true,
                    },
                  },
                },
              },
            },
          });

    const isVendor = profile.userMappings.some(
      (mapping) => mapping.role.code === ROLE_CODES.VENDOR,
    );

    let effectiveRolePermissions = rolePermissions;
    if (isVendor && !isAdmin) {
      const hasProposal = await this.vendorHasAnyProposal(profile.id);
      effectiveRolePermissions = applyVendorProposalPermissionGate(
        rolePermissions,
        { isVendor: true, hasProposal },
      );
    }

    const permissions = [
      ...new Set(
        effectiveRolePermissions
          .filter((row) => row.component.isActive)
          .map((row) => row.component.code),
      ),
    ].sort();

    const navRows = effectiveRolePermissions;

    const avatar =
      (profile.avatarAttachmentId
        ? await this.db.fileAttachments.findFirst({
            where: {
              id: profile.avatarAttachmentId,
              isActive: true,
            },
            select: { fileKey: true },
          })
        : null) ??
      (await this.db.fileAttachments.findFirst({
        where: {
          sourceType: ATTACHMENT_SOURCE_USER_PROFILE,
          sourceId: profile.id,
          kind: ATTACHMENT_KIND.avatar,
          isActive: true,
        },
        orderBy: { createdAt: 'desc' },
        select: { fileKey: true },
      }));
    const avatarUrl = await tryPresignedDownloadUrl(avatar?.fileKey);

    const platform = await this.db.platformSettings.findFirst({
      where: { isActive: true },
      orderBy: { updatedAt: 'desc' },
      select: {
        platformTheme: true,
        language: true,
        dateFormat: true,
        timeFormat: true,
        websiteTitle: true,
        logoId: true,
        darkLogoId: true,
        primaryColor: true,
        secondaryColor: true,
      },
    });

    const [logoPreviewUrl, darkLogoPreviewUrl] = await Promise.all([
      this.previewLogoUrl(platform?.logoId),
      this.previewLogoUrl(platform?.darkLogoId),
    ]);

    const capacity = await loadCapacityForProfile(this.db);

    return {
      profile: this.toDetails(profile, avatarUrl),
      assignments: profile.userMappings.map((mapping) => ({
        departmentId: mapping.departmentId,
        departmentName: mapping.department.name,
        roleId: mapping.roleId,
        roleName: mapping.role.name,
        roleCode: mapping.role.code,
      })),
      permissions,
      navigation: buildNavigation(navRows),
      platformDefaults: {
        theme:
          platform?.platformTheme === 'light' ||
          platform?.platformTheme === 'dark' ||
          platform?.platformTheme === 'system'
            ? platform.platformTheme
            : 'system',
        language: platform?.language?.trim() || 'en',
        dateFormat: platform?.dateFormat?.trim() || 'DD/MM/YYYY',
        timeFormat: platform?.timeFormat?.trim() || 'HH:mm',
        websiteTitle: platform?.websiteTitle?.trim() || null,
        logoPreviewUrl,
        darkLogoPreviewUrl,
        primaryColor: resolveBrandColor(
          platform?.primaryColor,
          DEFAULT_PRIMARY_COLOR,
        ),
        secondaryColor: resolveBrandColor(
          platform?.secondaryColor,
          DEFAULT_SECONDARY_COLOR,
        ),
      },
      capacity,
    };
  }

  private async previewLogoUrl(
    logoId: string | null | undefined,
  ): Promise<string | null> {
    if (!logoId) return null;
    try {
      const att = await this.db.fileAttachments.findFirst({
        where: { id: logoId, isActive: true },
        select: { fileKey: true },
      });
      return (await tryPresignedDownloadUrl(att?.fileKey)) ?? null;
    } catch {
      // ponytail: branding columns missing until V165 — skip
      return null;
    }
  }

  /**
   * Presign a PUT for an avatar (or document) under `{clientSlug}/{purpose}/`.
   */
  async presignUpload(
    dto: PresignProfileUploadDto,
  ): Promise<PresignProfileUploadResponseDto> {
    const result = await createPresignedUploadUrl({
      filename: dto.filename,
      contentType: dto.contentType,
      purpose: dto.purpose ?? 'avatar',
    });
    return {
      uploadUrl: result.uploadUrl,
      fileKey: result.fileKey,
    };
  }

  /**
   * Vendor-only: verify the current password, set a new hash, clear the
   * first-password flag. Session stays valid.
   *
   * @param session Better Auth session.
   * @param data Current / new / confirm passwords.
   * @returns Refreshed profile envelope.
   */
  async changePassword(
    session: UserSession,
    data: ChangePasswordDto,
  ): Promise<ProfileResponseDto> {
    const currentPassword = data.currentPassword ?? '';
    const newPassword = data.newPassword ?? '';
    const confirmPassword = data.confirmPassword ?? '';

    if (!currentPassword || !newPassword || !confirmPassword) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Current password, new password, and confirm password are required.',
      );
    }
    if (newPassword !== confirmPassword) {
      throw new ApiError('VALIDATION_ERROR', 'Passwords do not match.');
    }
    if (newPassword === currentPassword) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'New password must be different from the current password.',
      );
    }
    if (!isStrongPassword(newPassword)) {
      throw new ApiError('VALIDATION_ERROR', PASSWORD_COMPLEXITY_MESSAGE);
    }

    const email = session.user.email?.trim().toLowerCase();
    const authUserId = session.user.id;
    if (!email || !authUserId) {
      throw new ApiError('VALIDATION_ERROR', 'Session user email is required.');
    }

    const profile = await this.db.userProfile.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: {
        id: true,
        userMappings: {
          where: { isActive: true },
          select: { role: { select: { code: true } } },
        },
      },
    });
    if (!profile) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Profile not found.');
    }

    const isVendor = profile.userMappings.some(
      (mapping) => mapping.role.code === ROLE_CODES.VENDOR,
    );
    if (!isVendor) {
      throw new ApiError(
        'FORBIDDEN',
        'Only vendor accounts can change password here.',
      );
    }

    const account = await this.db.authAccount.findFirst({
      where: { userId: authUserId, providerId: 'credential' },
      select: { id: true, password: true },
    });
    if (!account?.password) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Password login is not available for this account.',
      );
    }

    const currentOk = await verifyPassword({
      hash: account.password,
      password: currentPassword,
    });
    if (!currentOk) {
      throw new ApiError('VALIDATION_ERROR', 'Current password is incorrect.');
    }

    const passwordHash = await hashPassword(newPassword);
    await this.db.$transaction(async (tx) => {
      await tx.authAccount.update({
        where: { id: account.id },
        data: { password: passwordHash, updatedAt: new Date() },
      });
      await tx.userProfile.update({
        where: { id: profile.id },
        data: { mustChangePassword: false, updatedAt: new Date() },
      });
    });

    return this.getProfile(session);
  }

  /**
   * Updates the signed-in user's editable profile fields (name, phone, avatar,
   * delegation).
   *
   * @param session Better Auth session.
   * @param data Partial profile fields.
   * @returns Full refreshed profile envelope.
   */
  async updateProfile(
    session: UserSession,
    data: UpdateProfileDto,
  ): Promise<ProfileResponseDto> {
    const email = session.user.email?.trim().toLowerCase();
    if (!email) {
      throw new ApiError('VALIDATION_ERROR', 'Session user email is required.');
    }

    const firstName = data.firstName?.trim();
    const lastName = data.lastName?.trim();
    const phone = data.phone?.trim();
    const avatarFileKey =
      data.avatar === null ? undefined : data.avatar?.fileKey?.trim();
    const clearAvatar = data.avatar === null;
    const delegationPatch =
      data.delegateUserId !== undefined ||
      data.delegateUserType !== undefined ||
      data.delegateFrom !== undefined ||
      data.delegateTo !== undefined ||
      data.delegateIsActive !== undefined;

    if (data.firstName !== undefined && !firstName) {
      throw new ApiError('VALIDATION_ERROR', 'First name is required.');
    }
    if (data.lastName !== undefined && !lastName) {
      throw new ApiError('VALIDATION_ERROR', 'Last name is required.');
    }
    if (data.phone !== undefined && !phone) {
      throw new ApiError('VALIDATION_ERROR', 'Phone is required.');
    }
    if (data.avatar !== undefined && !clearAvatar && !avatarFileKey) {
      throw new ApiError('VALIDATION_ERROR', 'Avatar fileKey is required.');
    }

    const existing = await this.db.userProfile.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        delegateMappingsOwned: {
          take: 1,
          orderBy: { updatedAt: 'desc' },
          select: {
            id: true,
            delegateUserId: true,
            delegateType: true,
            delegatesFrom: true,
            delegatesTo: true,
            isActive: true,
          },
        },
      },
    });
    if (!existing) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Profile not found.');
    }

    const currentDelegate = existing.delegateMappingsOwned[0] ?? null;
    const previousDelegateId = currentDelegate?.delegateUserId ?? null;
    let nextDelegateId: string | null = currentDelegate?.delegateUserId ?? null;
    let nextDelegateType: DelegateUserType | null = null;
    if (isDelegateUserType(currentDelegate?.delegateType)) {
      nextDelegateType = currentDelegate.delegateType;
    }
    let nextDelegateFrom = dateOnlyIso(currentDelegate?.delegatesFrom);
    let nextDelegateTo = dateOnlyIso(currentDelegate?.delegatesTo);
    let nextDelegateIsActive = currentDelegate?.isActive ?? false;

    if (delegationPatch) {
      if (data.delegateUserId !== undefined) {
        const raw = data.delegateUserId?.trim() || null;
        nextDelegateId = raw;
      }
      if (nextDelegateId === existing.id) {
        throw new ApiError(
          'VALIDATION_ERROR',
          'You cannot delegate to yourself.',
        );
      }
      if (!nextDelegateId) {
        nextDelegateType = null;
        nextDelegateFrom = null;
        nextDelegateTo = null;
        nextDelegateIsActive = false;
      } else {
        if (data.delegateIsActive !== undefined) {
          nextDelegateIsActive = data.delegateIsActive;
        } else if (data.delegateUserId !== undefined) {
          // New/changed user without explicit flag → active
          nextDelegateIsActive = true;
        }

        const type =
          data.delegateUserType !== undefined
            ? data.delegateUserType
            : nextDelegateType;
        if (!isDelegateUserType(type)) {
          throw new ApiError(
            'VALIDATION_ERROR',
            'Delegate type must be always or until.',
          );
        }
        nextDelegateType = type;
        if (type === DELEGATE_USER_TYPE.UNTIL) {
          const from =
            data.delegateFrom !== undefined
              ? data.delegateFrom?.trim() || null
              : nextDelegateFrom;
          const to =
            data.delegateTo !== undefined
              ? data.delegateTo?.trim() || null
              : nextDelegateTo;
          if (nextDelegateIsActive && (!from || !to)) {
            throw new ApiError(
              'VALIDATION_ERROR',
              'From and to dates are required for until delegation.',
            );
          }
          if (from && to && from > to) {
            throw new ApiError(
              'VALIDATION_ERROR',
              'Delegate from date must be on or before to date.',
            );
          }
          nextDelegateFrom = from;
          nextDelegateTo = to;
        } else {
          const from =
            data.delegateFrom !== undefined
              ? data.delegateFrom?.trim() || null
              : nextDelegateFrom;
          nextDelegateFrom =
            from ?? new Date().toISOString().slice(0, 10);
          nextDelegateTo = null;
        }

        if (nextDelegateIsActive && !nextDelegateFrom) {
          throw new ApiError(
            'VALIDATION_ERROR',
            'Delegate from date is required.',
          );
        }

        const found = await this.db.userProfile.findFirst({
          where: {
            id: nextDelegateId,
            isActive: true,
            ...excludeVendorUsers(),
          },
          select: { id: true },
        });
        if (!found) {
          throw new ApiError(
            'VALIDATION_ERROR',
            'Delegate user was not found, is inactive, or is not an internal user.',
          );
        }
      }
    }

    const nextFirst = firstName ?? existing.firstName;
    const nextLast = lastName ?? existing.lastName;
    const displayName = `${nextFirst} ${nextLast}`.trim();

    await this.db.$transaction(async (tx) => {
      await tx.userProfile.update({
        where: { id: existing.id },
        data: {
          ...(firstName !== undefined ? { firstName } : {}),
          ...(lastName !== undefined ? { lastName } : {}),
          ...(phone !== undefined ? { phone } : {}),
          updatedBy: existing.id,
          updatedAt: new Date(),
        },
      });

      if (data.firstName !== undefined || data.lastName !== undefined) {
        await tx.authUser.update({
          where: { email: existing.email },
          data: {
            name: displayName,
            updatedAt: new Date(),
          },
        });
      }

      if (clearAvatar) {
        await clearUserProfileAvatar(tx, existing.id, existing.id);
      } else if (data.avatar && avatarFileKey) {
        await replaceUserProfileAvatar(
          tx,
          existing.id,
          {
            fileKey: avatarFileKey,
            originalFileName: data.avatar.originalFileName,
            contentType: data.avatar.contentType,
            sizeBytes: data.avatar.sizeBytes,
          },
          existing.id,
        );
      }

      if (delegationPatch) {
        await this.syncDelegateAssignments(tx, {
          actorId: existing.id,
          previousMappingId: currentDelegate?.id ?? null,
          previousUserId: currentDelegate?.delegateUserId ?? null,
          previousWasActive: currentDelegate?.isActive ?? false,
          nextUserId: nextDelegateId,
          delegateUserType: nextDelegateType,
          delegateFrom: nextDelegateFrom,
          delegateTo: nextDelegateTo,
          isActive: nextDelegateIsActive,
        });
      }
    });

    if (delegationPatch) {
      const prevActive = currentDelegate?.isActive ?? false;
      const prevType = isDelegateUserType(currentDelegate?.delegateType)
        ? currentDelegate.delegateType
        : null;
      const prevFrom = dateOnlyIso(currentDelegate?.delegatesFrom);
      const prevTo = dateOnlyIso(currentDelegate?.delegatesTo);

      const lostActiveDelegate =
        Boolean(previousDelegateId) &&
        prevActive &&
        (!nextDelegateIsActive ||
          !nextDelegateId ||
          previousDelegateId !== nextDelegateId);

      if (lostActiveDelegate && previousDelegateId) {
        await this.delegateNotifications.notifyDisabled({
          ownerId: existing.id,
          delegateUserId: previousDelegateId,
          reason: 'removed',
        });
      }

      if (nextDelegateId && nextDelegateIsActive) {
        const gainedOrReplaced =
          !prevActive || previousDelegateId !== nextDelegateId;
        const settingsChanged =
          previousDelegateId === nextDelegateId &&
          prevActive &&
          (prevType !== nextDelegateType ||
            prevFrom !== nextDelegateFrom ||
            prevTo !== nextDelegateTo);

        if (gainedOrReplaced || settingsChanged) {
          await this.delegateNotifications.notifyEnabled({
            ownerId: existing.id,
            delegateUserId: nextDelegateId,
            delegateFrom: nextDelegateFrom,
            delegateTo: nextDelegateTo,
          });
        }
      }

      const activeMapping = await this.db.delegateUserMapping.findFirst({
        where: { userId: existing.id, isActive: true },
        select: { id: true },
        orderBy: { updatedAt: 'desc' },
      });
      if (
        currentDelegate?.id &&
        currentDelegate.id !== activeMapping?.id
      ) {
        this.scheduledJobActionSync.afterDelegateMappingRemoved(
          currentDelegate.id,
        );
      }
      if (activeMapping) {
        this.scheduledJobActionSync.afterDelegateMappingChange(activeMapping.id);
      } else if (currentDelegate?.id) {
        this.scheduledJobActionSync.afterDelegateMappingRemoved(
          currentDelegate.id,
        );
      }
    }

    return this.getProfile(session);
  }

  /**
   * Upsert `delegateUserMapping` + shared open-ended delegate_user
   * `userMapping`; orphan-clear when deactivated.
   */
  private async syncDelegateAssignments(
    tx: Tx,
    input: {
      actorId: string;
      previousMappingId: string | null;
      previousUserId: string | null;
      previousWasActive: boolean;
      nextUserId: string | null;
      delegateUserType: DelegateUserType | null;
      delegateFrom: string | null;
      delegateTo: string | null;
      isActive: boolean;
    },
  ): Promise<void> {
    const {
      actorId,
      previousMappingId,
      previousUserId,
      previousWasActive,
      nextUserId,
      delegateUserType,
      isActive,
    } = input;
    const [department, role] = await Promise.all([
      tx.department.findFirst({
        where: {
          code: PROFILE_DELEGATION.departmentCode,
          isActive: true,
        },
        select: { id: true },
      }),
      tx.role.findFirst({
        where: {
          code: PROFILE_DELEGATION.roleCode,
          isActive: true,
        },
        select: { id: true },
      }),
    ]);

    if (!department) {
      throw new ApiError(
        'VALIDATION_ERROR',
        `Delegation department "${PROFILE_DELEGATION.departmentCode}" was not found.`,
      );
    }
    if (!role) {
      throw new ApiError(
        'VALIDATION_ERROR',
        `Delegation role "${PROFILE_DELEGATION.roleCode}" was not found.`,
      );
    }

    const { id: departmentId } = department;
    const { id: roleId } = role;
    const now = new Date();

    const sameDelegate =
      Boolean(nextUserId) &&
      previousUserId === nextUserId &&
      Boolean(previousMappingId);

    // Cleared assignment — soft-deactivate prior mapping + orphan role.
    if (!nextUserId || !delegateUserType) {
      if (previousMappingId) {
        await tx.delegateUserMapping.update({
          where: { id: previousMappingId },
          data: { isActive: false, updatedBy: actorId, updatedAt: now },
        });
      }
      if (previousUserId && previousWasActive) {
        await clearDelegateRoleIfOrphaned(tx, {
          delegateUserId: previousUserId,
          roleId,
          actorId,
          now,
        });
      }
      return;
    }

    const delegatesFrom = input.delegateFrom
      ? new Date(`${input.delegateFrom.slice(0, 10)}T00:00:00.000Z`)
      : new Date();
    const delegatesTo =
      delegateUserType === DELEGATE_USER_TYPE.UNTIL && input.delegateTo
        ? new Date(`${input.delegateTo.slice(0, 10)}T00:00:00.000Z`)
        : null;

    // Soft-inactive: keep mapping rows, skip role grant.
    if (!isActive) {
      if (sameDelegate && previousMappingId) {
        await tx.delegateUserMapping.update({
          where: { id: previousMappingId },
          data: {
            delegateType: delegateUserType,
            delegatesFrom,
            delegatesTo,
            isActive: false,
            updatedBy: actorId,
            updatedAt: now,
          },
        });
      } else {
        if (previousMappingId && !sameDelegate) {
          await tx.delegateUserMapping.update({
            where: { id: previousMappingId },
            data: { isActive: false, updatedBy: actorId, updatedAt: now },
          });
        }
        await tx.delegateUserMapping.create({
          data: {
            userId: actorId,
            delegateUserId: nextUserId,
            delegateType: delegateUserType,
            delegatesFrom,
            delegatesTo,
            isActive: false,
            createdBy: actorId,
            updatedBy: actorId,
          },
        });
      }
      if (previousUserId && previousWasActive) {
        await clearDelegateRoleIfOrphaned(tx, {
          delegateUserId: previousUserId,
          roleId,
          actorId,
          now,
        });
      }
      return;
    }

    if (previousMappingId && !sameDelegate) {
      await tx.delegateUserMapping.update({
        where: { id: previousMappingId },
        data: { isActive: false, updatedBy: actorId, updatedAt: now },
      });
      if (previousUserId && previousUserId !== nextUserId) {
        await clearDelegateRoleIfOrphaned(tx, {
          delegateUserId: previousUserId,
          roleId,
          actorId,
          now,
        });
      }
    }

    const existingRoleMapping = await tx.userMapping.findFirst({
      where: { userId: nextUserId, departmentId, roleId },
      orderBy: [{ isActive: 'desc' }, { updatedAt: 'desc' }],
      select: { id: true },
    });

    let userMappingId: string;
    if (existingRoleMapping) {
      await tx.userMapping.update({
        where: { id: existingRoleMapping.id },
        data: {
          isActive: true,
          // ponytail: open-ended role — do not copy until/always onto effectiveTo
          updatedBy: actorId,
          updatedAt: now,
        },
      });
      userMappingId = existingRoleMapping.id;
    } else {
      const created = await tx.userMapping.create({
        data: {
          userId: nextUserId,
          departmentId,
          roleId,
          isActive: true,
          createdBy: actorId,
          updatedBy: actorId,
        },
        select: { id: true },
      });
      userMappingId = created.id;
    }

    if (sameDelegate && previousMappingId) {
      await tx.delegateUserMapping.update({
        where: { id: previousMappingId },
        data: {
          delegateType: delegateUserType,
          delegatesFrom,
          delegatesTo,
          userMappingId,
          isActive: true,
          updatedBy: actorId,
          updatedAt: now,
        },
      });
    } else {
      await tx.delegateUserMapping.create({
        data: {
          userId: actorId,
          delegateUserId: nextUserId,
          userMappingId,
          delegateType: delegateUserType,
          delegatesFrom,
          delegatesTo,
          isActive: true,
          createdBy: actorId,
          updatedBy: actorId,
        },
      });
    }

    await tx.userProfile.update({
      where: { id: nextUserId },
      data: { isDelegateUser: true, updatedBy: actorId, updatedAt: now },
    });
  }

  private toDetails(
    profile: {
      id: string;
      firstName: string;
      lastName: string;
      email: string;
      employeeId: string | null;
      phone: string | null;
      isActive: boolean;
      primaryManagerId: string | null;
      secondaryManagerId: string | null;
      primaryManager?: { firstName: string; lastName: string } | null;
      secondaryManager?: { firstName: string; lastName: string } | null;
      delegateMappingsOwned?: Array<{
        delegateUserId: string;
        delegateType: string;
        delegatesFrom: Date | null;
        delegatesTo: Date | null;
        isActive?: boolean;
        delegateUser?: { firstName: string; lastName: string } | null;
      }>;
      mustChangePassword?: boolean;
      userAccountType?: 'internal' | 'external' | string;
    },
    avatarUrl: string | null = null,
  ): ProfileDetailsResponseDto {
    const mapping = profile.delegateMappingsOwned?.[0];
    const delegateUserType = isDelegateUserType(mapping?.delegateType)
      ? mapping.delegateType
      : null;
    return {
      id: profile.id,
      firstName: profile.firstName,
      lastName: profile.lastName,
      name: `${profile.firstName} ${profile.lastName}`.trim(),
      email: profile.email,
      employeeId: profile.employeeId,
      phone: profile.phone,
      status: profile.isActive ? 'active' : 'inactive',
      primaryManagerId: profile.primaryManagerId,
      secondaryManagerId: profile.secondaryManagerId,
      primaryManagerName: managerDisplayName(profile.primaryManager),
      secondaryManagerName: managerDisplayName(profile.secondaryManager),
      avatarUrl,
      delegateUserId: mapping?.delegateUserId ?? null,
      delegateUserName: managerDisplayName(mapping?.delegateUser),
      delegateUserType,
      delegateFrom: dateOnlyIso(mapping?.delegatesFrom),
      delegateTo: dateOnlyIso(mapping?.delegatesTo),
      delegateIsActive: Boolean(mapping?.isActive),
      mustChangePassword: Boolean(profile.mustChangePassword),
      userAccountType:
        profile.userAccountType === 'external' ? 'external' : 'internal',
    };
  }

  private async vendorHasAnyProposal(profileId: string): Promise<boolean> {
    const org = await this.db.organisations.findFirst({
      where: { linkedUserProfileId: profileId, isActive: true },
      select: { id: true },
    });
    if (!org) {
      return false;
    }
    const count = await this.db.proposalSubmissions.count({
      where: { vendorId: org.id, isActive: true },
    });
    return count > 0;
  }
}
