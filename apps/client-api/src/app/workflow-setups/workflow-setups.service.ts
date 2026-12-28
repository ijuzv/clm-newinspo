import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PrismaService } from '@clm/client-database';
import { WORKFLOW_SETUP_STATUS, isWorkflowSetupStatus } from '@clm/workflow';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import {
  DeleteWorkflowSetupResponseDto,
  GetWorkflowSetupResponseDto,
  ListWorkflowSetupsResponseDto,
  type SaveWorkflowSetupRequestDto,
  SaveWorkflowSetupResponseDto,
  type WorkflowLevelDto,
  type WorkflowSetupListStatus,
} from './dto/index.js';
import { resolveActorProfileId } from '../user-management/common/actor.js';
import {
  assertValidApproverType,
  assertValidOperatorType,
  mapDetail,
  mapListItem,
  mapOptionsToPrisma,
  mapSaveResponse,
  normalizeCondition,
  sortLevels,
  toDateOrNull,
} from './workflow-setups.schema.mapper.js';

type Tx = Prisma.TransactionClient;

@Injectable()
export class WorkflowSetupsService {
  constructor(private readonly db: PrismaService) {}

  async list(
    query: {
      status?: WorkflowSetupListStatus;
      page?: number | string;
      limit?: number | string;
    } = {},
  ): Promise<ListWorkflowSetupsResponseDto> {
    const status = query.status;
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 9));
    const skip = (page - 1) * limit;

    const where =
      status === 'inactive'
        ? { isActive: false }
        : status === WORKFLOW_SETUP_STATUS.PUBLISHED ||
            status === WORKFLOW_SETUP_STATUS.DRAFT
          ? { isActive: true, status }
          : { isActive: true };

    const [rows, total] = await Promise.all([
      this.db.workflowSetups.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          name: true,
          description: true,
          status: true,
          isActive: true,
          versionNumber: true,
          formTemplateId: true,
          createdAt: true,
          updatedAt: true,
          createdBy: true,
          formTemplates: {
            select: {
              id: true,
              title: true,
              isActive: true,
              status: true,
              updatedAt: true,
              formType: { select: { code: true, name: true } },
            },
          },
          formTypes: { select: { code: true, name: true } },
          userProfiles_workflowSetups_createdByTouserProfiles: {
            select: { firstName: true, lastName: true },
          },
          _count: {
            select: {
              workflowLevels:
                status === 'inactive'
                  ? true
                  : { where: { isActive: true } },
            },
          },
        },
      }),
      this.db.workflowSetups.count({ where }),
    ]);

    const response = new ListWorkflowSetupsResponseDto();
    response.data = rows.map(mapListItem);
    response.total = total;
    response.page = page;
    response.limit = limit;
    return response;
  }

  async getById(id: string): Promise<GetWorkflowSetupResponseDto> {
    const setup = await this.db.workflowSetups.findFirst({
      where: { id },
      select: { id: true, isActive: true },
    });
    if (!setup) {
      throw new NotFoundException('Workflow not found');
    }

    const snapshot = !setup.isActive;

    const row = await this.db.workflowSetups.findFirst({
      where: { id },
      include: {
        formTemplates: { select: { id: true, title: true, formTypeId: true } },
        formTypes: { select: { id: true, code: true, name: true } },
        workflowLevels: {
          ...(snapshot ? {} : { where: { isActive: true } }),
          orderBy: snapshot ? { createdAt: 'asc' } : { levelOrder: 'asc' },
          include: {
            roles: { select: { id: true, code: true, name: true } },
            workflowBusinessConditions: {
              ...(snapshot ? {} : { where: { isActive: true } }),
              include: {
                formFields: {
                  select: { id: true, fieldKey: true, label: true },
                },
              },
            },
            workflowLevelOptions: true,
          },
        },
      },
    });

    if (!row) {
      throw new NotFoundException('Workflow not found');
    }

    return mapDetail({
      ...row,
      formTypeId: (row as { formTypeId?: string | null }).formTypeId ?? null,
      formTypes:
        (row as { formTypes?: { id: string; code: string; name: string } | null })
          .formTypes ?? null,
    });
  }

  async delete(
    id: string,
    session: UserSession,
  ): Promise<DeleteWorkflowSetupResponseDto> {
    const existing = await this.db.workflowSetups.findFirst({
      where: { id, isActive: true },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Workflow not found');
    }

    const actorId = await resolveActorProfileId(this.db, session);
    await this.db.workflowSetups.update({
      where: { id },
      data: { isActive: false, updatedBy: actorId },
    });

    const response = new DeleteWorkflowSetupResponseDto();
    response.ok = true;
    response.id = id;
    response.message = 'Workflow deleted';
    return response;
  }

  /**
   * Retires an active published setup and inserts a new published row with the
   * next versionNumber. Does not mutate the source setup's content.
   */
  async publishNewVersion(
    sourceId: string,
    dto: SaveWorkflowSetupRequestDto,
    session: UserSession,
  ): Promise<SaveWorkflowSetupResponseDto> {
    const publishDto: SaveWorkflowSetupRequestDto = {
      ...dto,
      status: WORKFLOW_SETUP_STATUS.PUBLISHED,
    };
    this.validateRequest(publishDto);
    const actorId = await resolveActorProfileId(this.db, session);
    const levels = sortLevels(publishDto.levels);

    return this.db.$transaction(async (tx) => {
      const existing = await tx.workflowSetups.findFirst({
        where: { id: sourceId, isActive: true },
      });
      if (!existing) {
        throw new NotFoundException('Workflow not found');
      }
      if (existing.status !== WORKFLOW_SETUP_STATUS.PUBLISHED) {
        throw new BadRequestException(
          'Only published workflows can create a new version',
        );
      }
      if (publishDto.formTemplateId !== existing.formTemplateId) {
        throw new BadRequestException(
          'Cannot change the linked form when publishing a new version',
        );
      }

      await this.assertFormTemplate(
        tx,
        publishDto.formTemplateId,
        publishDto.formTypeId,
      );
      await this.resolveLevelRoleIds(tx, levels);
      this.assertUniqueRoles(levels);

      await this.softDeactivateLevels(tx, sourceId, actorId);
      await tx.workflowSetups.update({
        where: { id: sourceId },
        data: { isActive: false, updatedBy: actorId },
      });

      const created = await this.createSetup(
        tx,
        publishDto,
        levels,
        WORKFLOW_SETUP_STATUS.PUBLISHED,
        actorId,
      );

      return {
        ...created,
        message: `Version ${created.versionNumber} published. Previous version moved to History.`,
      };
    });
  }

  async save(
    dto: SaveWorkflowSetupRequestDto,
    session: UserSession,
    setupId?: string,
  ): Promise<SaveWorkflowSetupResponseDto> {
    this.validateRequest(dto);
    const actorId = await resolveActorProfileId(this.db, session);
    const dbStatus = isWorkflowSetupStatus(dto.status)
      ? dto.status
      : WORKFLOW_SETUP_STATUS.DRAFT;
    const levels = sortLevels(dto.levels);

    return this.db.$transaction(async (tx) => {
      await this.assertFormTemplate(tx, dto.formTemplateId, dto.formTypeId);
      await this.resolveLevelRoleIds(tx, levels);
      this.assertUniqueRoles(levels);

      if (setupId != null) {
        return this.updateSetup(tx, setupId, dto, levels, dbStatus, actorId);
      }
      return this.createSetup(tx, dto, levels, dbStatus, actorId);
    });
  }

  private validateRequest(dto: SaveWorkflowSetupRequestDto): void {
    if (!dto.name?.trim()) {
      throw new BadRequestException('Name is required');
    }
    if (!dto.formTemplateId?.trim()) {
      throw new BadRequestException('formTemplateId is required');
    }
    if (!isWorkflowSetupStatus(dto.status)) {
      throw new BadRequestException(
        `Status must be ${WORKFLOW_SETUP_STATUS.DRAFT} or ${WORKFLOW_SETUP_STATUS.PUBLISHED}`,
      );
    }
    if (!Array.isArray(dto.levels) || dto.levels.length === 0) {
      throw new BadRequestException('Add at least one approval level');
    }

    const orders = new Set<number>();
    const roleKeys = new Set<string>();
    for (const level of dto.levels) {
      if (!Number.isInteger(level.levelOrder) || level.levelOrder < 1) {
        throw new BadRequestException('levelOrder must be a positive integer');
      }
      if (orders.has(level.levelOrder)) {
        throw new BadRequestException(
          `Duplicate levelOrder: ${level.levelOrder}`,
        );
      }
      orders.add(level.levelOrder);

      if (!assertValidApproverType(level.approverType)) {
        throw new BadRequestException(
          'approverType must be role_based, department_based, or reporting_manager',
        );
      }

      const roleKey = (level.roleId ?? level.roleCode ?? '')
        .trim()
        .toUpperCase();
      if (roleKey) {
        if (roleKeys.has(roleKey)) {
          throw new BadRequestException(
            'Each role can only be used on one workflow step',
          );
        }
        roleKeys.add(roleKey);
      }

      for (const condition of level.conditions ?? []) {
        if (!condition.formTemplateFieldId?.trim()) {
          throw new BadRequestException(
            'Condition formTemplateFieldId is required',
          );
        }
        if (!assertValidOperatorType(condition.operatorType)) {
          throw new BadRequestException(
            `Unsupported operatorType: ${condition.operatorType}`,
          );
        }
      }
    }
  }

  private async assertFormTemplate(
    tx: Tx,
    formTemplateId: string,
    formTypeId?: string | null,
  ): Promise<string> {
    const form = await tx.formTemplate.findFirst({
      where: { id: formTemplateId, isActive: true },
      select: { id: true, formTypeId: true },
    });
    if (!form) {
      throw new BadRequestException('Invalid formTemplateId');
    }
    if (formTypeId?.trim() && formTypeId.trim() !== form.formTypeId) {
      throw new BadRequestException(
        'formTypeId does not match the linked form template',
      );
    }
    return form.formTypeId;
  }

  /** Resolve roleCode → roleId when roleId is missing. */
  private async resolveLevelRoleIds(tx: Tx, levels: WorkflowLevelDto[]) {
    const codes = [
      ...new Set(
        levels
          .filter((l) => !l.roleId && l.roleCode)
          .map((l) => l.roleCode!.trim()),
      ),
    ];
    if (!codes.length) return;
    const roles = await tx.role.findMany({
      where: { code: { in: codes }, isActive: true },
      select: { id: true, code: true },
    });
    const byCode = new Map(roles.map((r) => [r.code, r.id]));
    for (const level of levels) {
      if (level.roleId || !level.roleCode) continue;
      const id = byCode.get(level.roleCode.trim());
      if (!id) {
        throw new BadRequestException(`Unknown role code: ${level.roleCode}`);
      }
      level.roleId = id;
    }
  }

  private assertUniqueRoles(levels: WorkflowLevelDto[]) {
    const seen = new Set<string>();
    for (const level of levels) {
      const key = (level.roleId ?? level.roleCode ?? '').trim().toUpperCase();
      if (!key) continue;
      if (seen.has(key)) {
        throw new BadRequestException(
          'Each role can only be used on one workflow step',
        );
      }
      seen.add(key);
    }
  }

  private async createSetup(
    tx: Tx,
    dto: SaveWorkflowSetupRequestDto,
    levels: WorkflowLevelDto[],
    dbStatus: 'draft' | 'published',
    actorId: string,
  ): Promise<SaveWorkflowSetupResponseDto> {
    const formTypeId = await this.assertFormTemplate(
      tx,
      dto.formTemplateId,
      dto.formTypeId,
    );

    // Drafts may coexist. Publish keeps one active published workflow per form type.
    if (dbStatus === 'published') {
      await this.publishLinkedFormTemplate(tx, dto.formTemplateId, actorId);
      await this.deactivatePublishedSiblings(tx, formTypeId, null, actorId);
    }

    const nextVersion = await this.nextVersionNumber(tx, dto.formTemplateId);

    const created = await tx.workflowSetups.create({
      data: {
        name: dto.name.trim(),
        description: dto.description ?? null,
        formTemplateId: dto.formTemplateId,
        formTypeId,
        status: dbStatus,
        versionNumber: nextVersion,
        isActive: true,
        createdBy: actorId,
        updatedBy: actorId,
      },
    });

    await this.createLevels(tx, created.id, levels, actorId);

    return mapSaveResponse(
      created,
      dbStatus === 'published'
        ? 'Workflow published. Linked form is now active.'
        : 'Draft saved.',
    );
  }

  private async updateSetup(
    tx: Tx,
    setupId: string,
    dto: SaveWorkflowSetupRequestDto,
    levels: WorkflowLevelDto[],
    dbStatus: 'draft' | 'published',
    actorId: string,
  ): Promise<SaveWorkflowSetupResponseDto> {
    const existing = await tx.workflowSetups.findFirst({
      where: { id: setupId, isActive: true },
    });
    if (!existing) {
      throw new NotFoundException('Workflow not found');
    }

    if (existing.status === WORKFLOW_SETUP_STATUS.PUBLISHED) {
      throw new BadRequestException(
        'Use POST /workflow-setups/:id/versions to publish a new version',
      );
    }

    const formTypeId = await this.assertFormTemplate(
      tx,
      dto.formTemplateId,
      dto.formTypeId,
    );

    if (dbStatus === WORKFLOW_SETUP_STATUS.PUBLISHED) {
      await this.publishLinkedFormTemplate(tx, dto.formTemplateId, actorId);
      await this.deactivatePublishedSiblings(tx, formTypeId, setupId, actorId);
    }

    const versionNumber =
      dbStatus === WORKFLOW_SETUP_STATUS.PUBLISHED
        ? await this.nextVersionNumber(tx, dto.formTemplateId)
        : existing.versionNumber;

    await this.softDeactivateLevels(tx, setupId, actorId);

    const updated = await tx.workflowSetups.update({
      where: { id: setupId },
      data: {
        name: dto.name.trim(),
        description: dto.description ?? null,
        formTemplateId: dto.formTemplateId,
        formTypeId,
        status: dbStatus,
        versionNumber,
        isActive: true,
        updatedBy: actorId,
      },
    });

    await this.createLevels(tx, setupId, levels, actorId);

    return mapSaveResponse(
      updated,
      dbStatus === WORKFLOW_SETUP_STATUS.PUBLISHED
        ? 'Workflow published. Linked form is now active.'
        : 'Draft saved.',
    );
  }

  /**
   * Soft-deactivates levels (keeps levelOrder — unique only among active rows).
   */
  private async softDeactivateLevels(
    tx: Tx,
    workflowSetupId: string,
    actorId: string,
  ) {
    const active = await tx.workflowLevels.findMany({
      where: { workflowSetupId, isActive: true },
      select: { id: true },
      orderBy: { levelOrder: 'asc' },
    });
    if (!active.length) return;

    for (const row of active) {
      await tx.workflowLevels.update({
        where: { id: row.id },
        data: {
          isActive: false,
          updatedBy: actorId,
        },
      });
      await tx.workflowBusinessConditions.updateMany({
        where: { workflowLevelId: row.id, isActive: true },
        data: { isActive: false, updatedBy: actorId },
      });
      await tx.workflowLevelOptions.updateMany({
        where: { workflowLevelId: row.id, isActive: true },
        data: { isActive: false, updatedBy: actorId },
      });
    }
  }

  /** Next versionNumber for a form template (includes inactive / draft rows). */
  private async nextVersionNumber(
    tx: Tx,
    formTemplateId: string,
  ): Promise<number> {
    const maxRow = await tx.workflowSetups.findFirst({
      where: { formTemplateId },
      select: { versionNumber: true },
      orderBy: { versionNumber: 'desc' },
    });
    return (maxRow?.versionNumber ?? 0) + 1;
  }

  /**
   * On workflow publish: flip the linked form template to `published` and
   * soft-deactivate other active *published* templates of the same form type.
   *
   * This ensures only one contract template is effectively "published" at a time,
   * while keeping `submitted` templates visible in dropdowns.
   */
  private async publishLinkedFormTemplate(
    tx: Tx,
    formTemplateId: string,
    actorId: string,
  ): Promise<void> {
    const template = await tx.formTemplate.findFirst({
      where: { id: formTemplateId },
      select: {
        id: true,
        status: true,
        isActive: true,
        formTypeId: true,
        formType: { select: { code: true } },
      },
    });

    if (!template) {
      throw new BadRequestException('Invalid formTemplateId');
    }

    // Soft-publish: do not mutate the template's field graph.
    if (template.status !== 'published' || !template.isActive) {
      await tx.formTemplate.update({
        where: { id: formTemplateId },
        data: {
          status: 'published',
          isActive: true,
          updatedBy: actorId,
        },
      });
    }

    // Keep only one active published template for non-questionnaires.
    if (template.formType.code !== 'questionnaire') {
      await tx.formTemplate.updateMany({
        where: {
          formTypeId: template.formTypeId,
          status: 'published',
          isActive: true,
          id: { not: template.id },
        },
        data: { isActive: false, updatedBy: actorId },
      });
    }
  }

  /**
   * On publish: soft-deactivate other active *published* setups for the same
   * form type so only one published workflow stays Active per type.
   * Prior rows move to History (`isActive: false`). Drafts are left alone.
   * Matches both setup.formTypeId and legacy rows that only have type via template.
   */
  private async deactivatePublishedSiblings(
    tx: Tx,
    formTypeId: string,
    keepId: string | null,
    actorId: string,
  ): Promise<void> {
    await tx.workflowSetups.updateMany({
      where: {
        status: 'published',
        isActive: true,
        ...(keepId ? { id: { not: keepId } } : {}),
        OR: [{ formTypeId }, { formTemplates: { formTypeId } }],
      },
      data: { isActive: false, updatedBy: actorId },
    });
  }

  private async createLevels(
    tx: Tx,
    workflowSetupId: string,
    levels: WorkflowLevelDto[],
    actorId: string,
  ) {
    for (const level of levels) {
      const created = await tx.workflowLevels.create({
        data: {
          workflowSetupId,
          levelOrder: level.levelOrder,
          roleId: level.roleId ?? null,
          approverType: level.approverType,
          businessLogicEnabled:
            level.businessLogicEnabled ??
            (level.conditions?.length ? true : false),
          conditionMatch:
            level.conditionMatch === 'any' ? 'any' : 'all',
          delegationApproval: level.delegationApproval ?? false,
          // Fixed delegate user removed from designer; keep column null.
          delegationApproverId: null,
          createdBy: actorId,
          updatedBy: actorId,
        },
      });

      const conditions = (level.conditions ?? []).map(normalizeCondition);
      if (conditions.length) {
        await tx.workflowBusinessConditions.createMany({
          data: conditions.map((c) => ({
            workflowLevelId: created.id,
            formTemplateFieldId: c.formTemplateFieldId,
            operatorType: c.operatorType,
            fieldValueText: c.fieldValueText ?? null,
            fieldDateValue: toDateOrNull(c.fieldDateValue),
            fieldValueFrom: c.fieldValueFrom ?? null,
            fieldValueTo: c.fieldValueTo ?? null,
            fieldDateFrom: toDateOrNull(c.fieldDateFrom),
            fieldDateTo: toDateOrNull(c.fieldDateTo),
            createdBy: actorId,
            updatedBy: actorId,
          })),
        });
      }

      await tx.workflowLevelOptions.create({
        data: {
          workflowLevelId: created.id,
          ...mapOptionsToPrisma(level.options),
          createdBy: actorId,
          updatedBy: actorId,
        },
      });
    }
  }
}
