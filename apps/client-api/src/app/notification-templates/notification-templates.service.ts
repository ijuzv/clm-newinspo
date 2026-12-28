import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PrismaService } from '@clm/client-database';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ActorPermissionsService } from '../common/actor-permissions.service.js';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { ApiError } from '../user-management/common/api-error.js';
import { resolveActorProfileId } from '../user-management/common/actor.js';
import type {
  CreateNotificationTemplateRequestDto,
  NotificationTemplateListFilterDto,
  UpdateNotificationTemplateRequestDto,
} from './dto/index.js';
import {
  GetNotificationTemplateListResponseDto,
  NotificationTemplateDetailsResponseDto,
  NotificationTemplateListItemResponseDto,
  NotificationTemplateTypeDropdownResponseDto,
  UpdateNotificationTemplateResponseDto,
} from './dto/index.js';

const SORT_ALLOWLIST = new Set(['name', 'createdAt', 'updatedAt']);

/** DB check constraint values (V13). */
const TRIGGER_DB = new Set(['automatic', 'manual']);

/**
 * Static module code → view-page permission for notification template gating.
 * ponytail: proposals share RFP page gate by product rule (not view_proposals_page).
 */
export const MODULE_VIEW_PERMISSION: Record<string, string> = {
  user_management: PERMISSIONS.VIEW_USER_PAGE,
  vendor_management: PERMISSIONS.VIEW_VENDOR_PAGE,
  contract_lifecycle: PERMISSIONS.VIEW_CONTRACT_PAGE,
  rfp_management: PERMISSIONS.VIEW_RFP_PAGE,
  proposals: PERMISSIONS.VIEW_RFP_PAGE,
  proposals_management: PERMISSIONS.VIEW_RFP_PAGE,
};

/**
 * Parse free-text notificationParams:
 * `"{{contract_id}}", "{{vendor_name}}"` → `['contract_id', 'vendor_name']`
 */
function parseNotificationParams(
  raw: string | null | undefined,
): string[] {
  if (!raw?.trim()) return [];
  const keys: string[] = [];
  const re = /\{\{\s*([^}]+?)\s*\}\}/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(raw)) !== null) {
    const key = match[1]?.trim();
    if (key && !keys.includes(key)) keys.push(key);
  }
  return keys;
}
const TYPE_INCLUDE = {
  notificationTemplateTypes: {
    select: {
      id: true,
      name: true,
      code: true,
      notificationParams: true,
      moduleId: true,
      modules: { select: { id: true, name: true } },
    },
  },
  userProfiles_notificationTemplates_createdByTouserProfiles: {
    select: { firstName: true, lastName: true },
  },
  userProfiles_notificationTemplates_updatedByTouserProfiles: {
    select: { firstName: true, lastName: true },
  },
} as const;

type TemplateWithType = {
  id: string;
  name: string;
  subject: string;
  message: string;
  isActive: boolean;
  createdBy: string | null;
  createdAt: Date;
  updatedBy: string | null;
  updatedAt: Date;
  triggerType: string;
  notificationTemplateTypes: {
    id: string;
    name: string;
    code: string;
    notificationParams: string | null;
    moduleId: string | null;
    modules: { id: string; name: string } | null;
  };
  userProfiles_notificationTemplates_createdByTouserProfiles: {
    firstName: string;
    lastName: string;
  } | null;
  userProfiles_notificationTemplates_updatedByTouserProfiles: {
    firstName: string;
    lastName: string;
  } | null;
};

function moduleRefFromType(row: {
  moduleId: string | null;
  modules: { id: string; name: string } | null;
}): { id: string; name: string } | null {
  if (row.modules) {
    return { id: row.modules.id, name: row.modules.name };
  }
  // Types without a real module are excluded from module→type pickers.
  return null;
}

function parseActiveFilter(
  value: boolean | string | undefined,
): boolean | undefined {
  if (value === undefined || value === '') return undefined;
  if (value === 'all' || value === 'All') return undefined;
  if (value === false || value === 'false' || value === '0') return false;
  return true;
}

/**
 * Notification template persistence: create, update, soft-delete, list, details, and type dropdown.
 */
@Injectable()
export class NotificationTemplatesService {
  constructor(
    private readonly db: PrismaService,
    private readonly actorPermissions: ActorPermissionsService,
  ) {}

  /**
   * Creates a notification template for a free type (no active template yet).
   * Soft-deleted templates do not block create — a new row is inserted.
   */
  async create(
    dto: CreateNotificationTemplateRequestDto,
    session: UserSession,
  ): Promise<UpdateNotificationTemplateResponseDto> {
    this.validateCreate(dto);
    await this.assertTypeAllowed(dto.typeId, session);
    const triggerType = this.normalizeTriggerType(dto.triggerType, true);

    const actorId = await this.resolveActorId(session);
    const message = dto.message;

    const existing = await this.db.notificationTemplates.findFirst({
      where: { templateTypeId: dto.typeId, isActive: true },
      select: { id: true },
    });
    if (existing) {
      throw new BadRequestException(
        'An active notification template already exists for this type',
      );
    }

    try {
      const created = await this.db.notificationTemplates.create({
        data: {
          name: dto.name.trim(),
          templateTypeId: dto.typeId,
          subject: dto.subject.trim(),
          message,
          triggerType,
          isActive: dto.active ?? true,
          createdBy: actorId,
          updatedBy: actorId,
        },
        select: { id: true },
      });
      const response = new UpdateNotificationTemplateResponseDto();
      response.message = 'Notification template created successfully';
      response.id = created.id;
      response.upserted = false;
      return response;
    } catch (error) {
      this.rethrowKnownPrisma(error, 'Failed to create notification template');
    }
  }

  /**
   * Updates a notification template by id.
   *
   * @param id - Template UUID.
   * @param dto - Partial update payload.
   * @param session - Authenticated session used to resolve `updatedBy`.
   * @returns Confirmation message.
   */
  async update(
    id: string,
    dto: UpdateNotificationTemplateRequestDto,
    session: UserSession,
  ): Promise<UpdateNotificationTemplateResponseDto> {
    const existing = await this.db.notificationTemplates.findFirst({
      where: { id },
      select: {
        id: true,
        notificationTemplateTypes: { select: { moduleId: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException(
        `Notification template with ID ${id} not found`,
      );
    }
    const allowed = await this.resolveAllowedModuleIds(session);
    this.assertModuleAllowed(
      existing.notificationTemplateTypes.moduleId,
      allowed,
    );

    if (dto.typeId != null) {
      await this.assertTypeAllowed(dto.typeId, session, allowed);
    }

    const actorId = await this.resolveActorId(session);
    // TODO: sanitize message HTML before persist
    const data: Prisma.notificationTemplatesUncheckedUpdateInput = {
      updatedBy: actorId,
    };

    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.typeId !== undefined) data.templateTypeId = dto.typeId;
    if (dto.subject !== undefined) data.subject = dto.subject.trim();
    if (dto.message !== undefined) data.message = dto.message;
    if (dto.triggerType !== undefined) {
      data.triggerType = this.normalizeTriggerType(dto.triggerType, false);
    }
    if (dto.active !== undefined) data.isActive = dto.active;

    try {
      await this.db.notificationTemplates.update({ where: { id }, data });
    } catch (error) {
      this.rethrowKnownPrisma(
        error,
        `Notification template with ID ${id} not found`,
      );
    }

    const response = new UpdateNotificationTemplateResponseDto();
    response.message = 'Notification template updated successfully';
    return response;
  }

  /**
   * Soft-deletes a notification template (`isActive = false`).
   *
   * @param id - Template UUID.
   * @param session - Authenticated session used to resolve `updatedBy`.
   * @returns Confirmation message.
   */
  async delete(
    id: string,
    session: UserSession,
  ): Promise<UpdateNotificationTemplateResponseDto> {
    const existing = await this.db.notificationTemplates.findFirst({
      where: { id },
      select: {
        id: true,
        notificationTemplateTypes: { select: { moduleId: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException(
        `Notification template with ID ${id} not found`,
      );
    }
    const allowed = await this.resolveAllowedModuleIds(session);
    this.assertModuleAllowed(
      existing.notificationTemplateTypes.moduleId,
      allowed,
    );

    const actorId = await this.resolveActorId(session);

    try {
      await this.db.notificationTemplates.update({
        where: { id },
        data: {
          isActive: false,
          updatedBy: actorId,
        },
      });
    } catch (error) {
      this.rethrowKnownPrisma(
        error,
        `Notification template with ID ${id} not found`,
      );
    }

    const response = new UpdateNotificationTemplateResponseDto();
    response.message = 'Notification template deleted successfully';
    return response;
  }

  /**
   * Paginated list of notification templates with optional filters.
   *
   * @param filter - Page, limit, search, sort, typeId, active.
   * @returns Paginated list payload.
   */
  async list(
    filter: NotificationTemplateListFilterDto,
    session: UserSession,
  ): Promise<GetNotificationTemplateListResponseDto> {
    const page = Math.max(1, Number(filter.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(filter.limit) || 10));
    const skip = (page - 1) * limit;

    const allowed = await this.resolveAllowedModuleIds(session);
    const allowedIds = [...allowed];

    if (filter.moduleId?.trim()) {
      this.assertModuleAllowed(filter.moduleId.trim(), allowed);
    }
    if (filter.typeId?.trim()) {
      await this.assertTypeAllowed(filter.typeId.trim(), session, allowed);
    }

    if (!allowedIds.length) {
      const empty = new GetNotificationTemplateListResponseDto();
      empty.data = [];
      empty.total = 0;
      empty.page = page;
      empty.limit = limit;
      return empty;
    }

    const where: Prisma.notificationTemplatesWhereInput = {
      isActive: true,
      notificationTemplateTypes: {
        moduleId: filter.moduleId?.trim()
          ? filter.moduleId.trim()
          : { in: allowedIds },
      },
    };
    const active = parseActiveFilter(filter.active);
    if (active !== undefined) where.isActive = active;
    if (filter.typeId) where.templateTypeId = filter.typeId;
    if (filter.search?.trim()) {
      where.name = { contains: filter.search.trim(), mode: 'insensitive' };
    }

    const sortBy =
      filter.sortBy && SORT_ALLOWLIST.has(filter.sortBy)
        ? filter.sortBy
        : 'createdAt';
    const sortDirection =
      filter.sortDirection === 'asc' || filter.sortDirection === 'desc'
        ? filter.sortDirection
        : 'desc';

    const [rows, total] = await Promise.all([
      this.db.notificationTemplates.findMany({
        where,
        include: TYPE_INCLUDE,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortDirection },
      }),
      this.db.notificationTemplates.count({ where }),
    ]);

    const response = new GetNotificationTemplateListResponseDto();
    response.data = rows.map((row) => this.mapToItem(row as TemplateWithType));
    response.total = total;
    response.page = page;
    response.limit = limit;
    return response;
  }

  /**
   * Loads a single notification template by id.
   *
   * @param id - Template UUID.
   * @returns Details payload with message and item.
   */
  async getById(
    id: string,
    session: UserSession,
  ): Promise<NotificationTemplateDetailsResponseDto> {
    const row = await this.db.notificationTemplates.findFirst({
      where: { id },
      include: TYPE_INCLUDE,
    });
    if (!row) {
      throw new NotFoundException(
        `Notification template with ID ${id} not found`,
      );
    }
    const allowed = await this.resolveAllowedModuleIds(session);
    this.assertModuleAllowed(
      (row as TemplateWithType).notificationTemplateTypes.moduleId,
      allowed,
    );

    const response = new NotificationTemplateDetailsResponseDto();
    response.message = 'Template details retrieved successfully';
    response.data = this.mapToItem(row as TemplateWithType);
    return response;
  }

  /**
   * Lists active notification template types for dropdowns (`id`, `name`, `code`).
   * When `excludeUsed` is true, omits types that already have an **active** template
   * (optionally keeping `keepTypeId` for edit forms). Soft-deleted templates free the type.
   * Types outside the caller's module view permissions are omitted (including keepTypeId).
   */
  async getTypeDropdown(
    session: UserSession,
    options?: {
      excludeUsed?: boolean | string;
      keepTypeId?: string;
    },
  ): Promise<NotificationTemplateTypeDropdownResponseDto> {
    const excludeUsed =
      options?.excludeUsed === true ||
      options?.excludeUsed === 'true' ||
      options?.excludeUsed === '1';
    const keepTypeId = options?.keepTypeId?.trim() || undefined;
    const allowed = await this.resolveAllowedModuleIds(session);
    const allowedIds = [...allowed];

    let usedTypeIds = new Set<string>();
    if (excludeUsed) {
      const used = await this.db.notificationTemplates.findMany({
        where: { isActive: true },
        select: { templateTypeId: true },
        distinct: ['templateTypeId'],
      });
      usedTypeIds = new Set(used.map((r) => r.templateTypeId));
    }

    const items = !allowedIds.length
      ? []
      : await this.db.notificationTemplateTypes.findMany({
          where: {
            isActive: true,
            moduleId: { in: allowedIds },
          },
          select: {
            id: true,
            name: true,
            code: true,
            notificationParams: true,
            moduleId: true,
            modules: { select: { id: true, name: true } },
          },
          orderBy: [{ modules: { name: 'asc' } }, { name: 'asc' }],
        });

    const filtered = excludeUsed
      ? items.filter(
          (t) =>
            !usedTypeIds.has(t.id) ||
            (keepTypeId != null && t.id === keepTypeId),
        )
      : items;

    const groups = new Map<
      string,
      {
        module: { id: string; name: string };
        types: Array<{
          id: string;
          name: string;
          code: string;
          parameters: string[];
          module: { id: string; name: string };
        }>;
      }
    >();

    for (const t of filtered) {
      const module = moduleRefFromType(t);
      if (!module) continue;
      let group = groups.get(module.id);
      if (!group) {
        group = { module, types: [] };
        groups.set(module.id, group);
      }
      group.types.push({
        id: t.id,
        name: t.name,
        code: t.code,
        parameters: parseNotificationParams(t.notificationParams),
        module,
      });
    }

    const sortedGroups = [...groups.values()].sort((a, b) =>
      a.module.name.localeCompare(b.module.name),
    );

    const response = new NotificationTemplateTypeDropdownResponseDto();
    response.message = 'Retrieved notification template types';
    response.data = sortedGroups;
    return response;
  }

  private mapTypePair(
    row: TemplateWithType['notificationTemplateTypes'],
  ): NotificationTemplateListItemResponseDto['type'] {
    const module = moduleRefFromType(row) ?? {
      id: row.moduleId ?? '',
      name: '—',
    };
    return {
      id: row.id,
      name: row.name,
      code: row.code,
      parameters: parseNotificationParams(row.notificationParams),
      module,
    };
  }

  private mapToItem(
    row: TemplateWithType,
  ): NotificationTemplateListItemResponseDto {
    const item = new NotificationTemplateListItemResponseDto();
    item.id = row.id;
    item.name = row.name;
    item.type = this.mapTypePair(row.notificationTemplateTypes);
    item.subject = row.subject;
    item.message = row.message;
    item.active = row.isActive;
    // Schema has no lastUsedAt; keep null for API compatibility
    item.lastUsedAt = null;
    item.createdById = row.createdBy;
    item.createdAt = row.createdAt.toISOString();
    item.updatedById = row.updatedBy;
    item.updatedAt = row.updatedAt.toISOString();
    const createdProfile =
      row.userProfiles_notificationTemplates_createdByTouserProfiles;
    item.createdByName = createdProfile
      ? `${createdProfile.firstName} ${createdProfile.lastName}`.trim() ||
        null
      : null;
    const updatedProfile =
      row.userProfiles_notificationTemplates_updatedByTouserProfiles;
    item.updatedByName = updatedProfile
      ? `${updatedProfile.firstName} ${updatedProfile.lastName}`.trim() ||
        null
      : null;
    item.triggerType = this.toApiTriggerType(row.triggerType);
    return item;
  }

  private validateCreate(dto: CreateNotificationTemplateRequestDto): void {
    if (!dto.name?.trim()) {
      throw new BadRequestException('name is required');
    }
    if (!dto.typeId?.trim()) {
      throw new BadRequestException('typeId is required');
    }
    if (!dto.subject?.trim()) {
      throw new BadRequestException('subject is required');
    }
    if (dto.message == null || !String(dto.message).trim()) {
      throw new BadRequestException('message is required');
    }
  }

  /**
   * Normalizes triggerType to DB values `automatic` | `manual`.
   *
   * @param value - Incoming trigger type (Automatic/Manual or lowercase).
   * @param allowDefault - When true and value is empty, returns automatic.
   */
  private normalizeTriggerType(
    value: string | undefined,
    allowDefault: boolean,
  ): string {
    const trimmed = value?.trim() ?? '';
    if (!trimmed) {
      if (allowDefault) return 'automatic';
      throw new BadRequestException('triggerType must be Automatic or Manual');
    }
    const normalized = trimmed.toLowerCase();
    if (!TRIGGER_DB.has(normalized)) {
      throw new BadRequestException('triggerType must be Automatic or Manual');
    }
    return normalized;
  }

  /** API / UI still use Automatic | Manual. */
  private toApiTriggerType(dbValue: string): string {
    return dbValue.toLowerCase() === 'manual' ? 'Manual' : 'Automatic';
  }

  private async assertTypeAllowed(
    typeId: string,
    session: UserSession,
    allowed?: Set<string>,
  ): Promise<void> {
    const type = await this.db.notificationTemplateTypes.findFirst({
      where: { id: typeId, isActive: true },
      select: { id: true, moduleId: true },
    });
    if (!type) {
      throw new BadRequestException(
        `Notification template type ${typeId} not found`,
      );
    }
    const allowedIds = allowed ?? (await this.resolveAllowedModuleIds(session));
    this.assertModuleAllowed(type.moduleId, allowedIds);
  }

  private assertModuleAllowed(
    moduleId: string | null | undefined,
    allowed: Set<string>,
  ): void {
    if (!moduleId || !allowed.has(moduleId)) {
      throw new ApiError(
        'FORBIDDEN',
        'You do not have permission to access this notification template module.',
      );
    }
  }

  private async resolveAllowedModuleIds(
    session: UserSession,
  ): Promise<Set<string>> {
    const profileId = await resolveActorProfileId(this.db, session);
    const { permissions, isAdmin } =
      await this.actorPermissions.resolveForProfile(profileId);
    if (isAdmin) {
      const modules = await this.db.module.findMany({
        where: {
          code: { in: Object.keys(MODULE_VIEW_PERMISSION) },
          isActive: true,
        },
        select: { id: true },
      });
      return new Set(modules.map((m) => m.id));
    }
    const permissionSet = new Set(permissions);
    const codes = Object.entries(MODULE_VIEW_PERMISSION)
      .filter(([, perm]) => permissionSet.has(perm))
      .map(([code]) => code);
    if (!codes.length) return new Set();
    const modules = await this.db.module.findMany({
      where: { code: { in: codes }, isActive: true },
      select: { id: true },
    });
    return new Set(modules.map((m) => m.id));
  }

  /** Resolves `userProfiles.id` for audit columns from the Better Auth session. */
  private resolveActorId(session: UserSession): Promise<string> {
    return resolveActorProfileId(this.db, session);
  }

  private rethrowKnownPrisma(error: unknown, notFoundMessage: string): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2025'
    ) {
      throw new NotFoundException(notFoundMessage);
    }
    if (
      error instanceof BadRequestException ||
      error instanceof NotFoundException ||
      error instanceof ApiError
    ) {
      throw error;
    }
    throw error;
  }
}
