import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PrismaService } from '@clm/client-database';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import {
  DeleteFormTemplateResponseDto,
  GetFormTemplateResponseDto,
  ListFormTemplateItemResponseDto,
  ListFormTemplatesResponseDto,
  type FormTemplateListStatus,
  type SaveFormTemplateRequestDto,
  SaveFormTemplateResponseDto,
} from './dto/index.js';
import {
  buildFormCode,
  getOptionItems,
  mapDbFieldToDto,
  mapFieldRow,
  mapTemplateSettings,
  mapTemplateSettingsToDto,
  resolveFormTypeCode,
} from './form-templates.schema.mapper.js';

type Tx = Prisma.TransactionClient;

/** Seed system user from V7__user_access_tables.sql */
const SYSTEM_USER_ID = '019f5ebf-45e2-7b54-baa6-ebbee44e6e59';

/**
 * Form template persistence: list, get, create/update (draft/publish), and soft-delete.
 *
 * Uses Prisma against the `forms` schema (`formTemplates`, `formFields`, options, rules).
 */
@Injectable()
export class FormTemplatesService {
  constructor(private readonly db: PrismaService) {}

  /**
   * Lists form templates with light schema (settings + formType only).
   * Supports page/limit pagination (default page=1, limit=9).
   *
   * @param query.status - Optional filter: `published` / `draft` / `submitted` / `inactive` / `working`.
   * @returns Paginated {@link ListFormTemplatesResponseDto}.
   */
  async list(
    query: {
      status?: FormTemplateListStatus;
      page?: number | string;
      limit?: number | string;
    } = {},
  ): Promise<ListFormTemplatesResponseDto> {
    const status = query.status;
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 9));
    const skip = (page - 1) * limit;

    const where: Prisma.FormTemplateWhereInput =
      status === 'inactive'
        ? { isActive: false }
        : status === 'working'
          ? { isActive: true, status: { in: ['draft', 'submitted'] } }
          : status === 'published' ||
              status === 'draft' ||
              status === 'submitted'
            ? { isActive: true, status }
            : { isActive: true };

    const [templates, total] = await Promise.all([
      this.db.formTemplate.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          title: true,
          description: true,
          status: true,
          isActive: true,
          formCode: true,
          version: true,
          createdAt: true,
          updatedAt: true,
          createdBy: true,
          layoutMode: true,
          columnCount: true,
          canvasWidth: true,
          canvasHeight: true,
          canvasScale: true,
          snapToGrid: true,
          loadingText: true,
          successTitle: true,
          successMessage: true,
          cancelConfirm: true,
          errorTitle: true,
          errorMessage: true,
          resetConfirm: true,
          validationMessage: true,
          formType: { select: { code: true } },
          createdByProfile: {
            select: { firstName: true, lastName: true },
          },
          // Prefer active published, else latest published version for this form.
          workflowSetups: {
            where: { status: 'published' },
            orderBy: [{ isActive: 'desc' }, { versionNumber: 'desc' }],
            take: 1,
            select: { id: true, name: true, updatedAt: true },
          },
        },
      }),
      this.db.formTemplate.count({ where }),
    ]);

    const data = templates.map((template) => {
      const item = new ListFormTemplateItemResponseDto();
      item.id = template.id;
      item.title = template.title;
      item.description = template.description;
      item.status = template.isActive ? template.status : 'inactive';
      item.form_type = template.formType.code;
      item.form_code = template.formCode;
      item.version = template.version;
      item.created_at = template.createdAt.toISOString();
      item.updated_at = template.updatedAt.toISOString();
      item.owner_id = template.createdBy;
      const mappedWorkflow = template.workflowSetups[0] ?? null;
      item.workflow_id = mappedWorkflow?.id ?? null;
      item.workflow_name = mappedWorkflow?.name ?? null;
      item.workflow_mapped_at = mappedWorkflow
        ? mappedWorkflow.updatedAt.toISOString()
        : null;
      const profile = template.createdByProfile;
      item.created_by_name = profile
        ? `${profile.firstName} ${profile.lastName}`.trim() || null
        : null;
      item.schema = {
        fields: [],
        settings: {
          layoutMode: template.layoutMode ?? undefined,
          columnCount: template.columnCount ?? undefined,
          canvasWidth: template.canvasWidth ?? undefined,
          canvasHeight: template.canvasHeight ?? undefined,
          canvasScale: template.canvasScale ?? undefined,
          snapToGrid: template.snapToGrid ?? undefined,
          loadingText: template.loadingText ?? undefined,
          successTitle: template.successTitle ?? undefined,
          successMessage: template.successMessage ?? undefined,
          cancelConfirm: template.cancelConfirm ?? undefined,
          errorTitle: template.errorTitle ?? undefined,
          errorMessage: template.errorMessage ?? undefined,
          resetConfirm: template.resetConfirm ?? undefined,
          validationMessage: template.validationMessage ?? undefined,
        },
        formType: template.formType.code,
      };
      return item;
    });

    const response = new ListFormTemplatesResponseDto();
    response.data = data;
    response.total = total;
    response.page = page;
    response.limit = limit;
    return response;
  }

  /**
   * Loads a form template with full schema for submit/preview (active or inactive).
   *
   * @param id - Form template UUID.
   * @returns {@link GetFormTemplateResponseDto} detail including fields, options, dependencies, and rules.
   * @throws NotFoundException when the template does not exist.
   */
  async getById(id: string): Promise<GetFormTemplateResponseDto> {
    const template = await this.db.formTemplate.findFirst({
      where: { id },
      include: {
        formType: { select: { code: true } },
        fields: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
          include: {
            inputOptions: {
              where: { isActive: true },
              orderBy: { displayOrder: 'asc' },
              select: {
                optionValue: true,
                optionLabel: true,
                displayOrder: true,
              },
            },
            dependenciesAsTarget: {
              where: { isActive: true },
              orderBy: { sortOrder: 'asc' },
              select: {
                sourceFieldId: true,
                operator: true,
                value: true,
                sortOrder: true,
              },
            },
            setValueRules: {
              where: { isActive: true },
              orderBy: { sortOrder: 'asc' },
              include: {
                conditions: {
                  where: { isActive: true },
                  orderBy: { sortOrder: 'asc' },
                  select: {
                    fieldId: true,
                    operator: true,
                    value: true,
                    sortOrder: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!template) {
      throw new NotFoundException('Form template not found');
    }

    const response = new GetFormTemplateResponseDto();
    response.id = template.id;
    response.title = template.title;
    response.description = template.description;
    response.status = template.isActive ? template.status : 'inactive';
    response.form_type = template.formType.code;
    response.form_code = template.formCode;
    response.version = template.version;
    response.created_at = template.createdAt.toISOString();
    response.owner_id = template.createdBy;
    response.approver_id = null;
    response.schema = {
      fields: template.fields.map((field) => mapDbFieldToDto(field)),
      settings: mapTemplateSettingsToDto(template),
      formType: template.formType.code,
    };
    return response;
  }

  /**
   * Reactivates a soft-deleted form template as a draft (same id).
   * Does not deactivate siblings — that runs only on publish.
   *
   * @param id - Form template UUID.
   * @param session - Authenticated session used to resolve `updatedBy`.
   * @returns {@link SaveFormTemplateResponseDto} reactivated draft summary.
   * @throws NotFoundException when the template is missing or already active.
   */
  async reactivate(
    id: string,
    session: UserSession,
  ): Promise<SaveFormTemplateResponseDto> {
    const existing = await this.db.formTemplate.findFirst({
      where: { id, isActive: false },
      select: {
        id: true,
        formCode: true,
        title: true,
        version: true,
        formTypeId: true,
        formType: { select: { code: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException('Inactive form template not found');
    }

    const actorId = await this.resolveActorId(session);
    const template = await this.db.formTemplate.update({
      where: { id },
      data: {
        isActive: true,
        status: 'draft',
        updatedBy: actorId,
      },
      select: {
        id: true,
        formCode: true,
        title: true,
        status: true,
        version: true,
        formTypeId: true,
      },
    });

    return this.buildResponse(
      template,
      existing.formType.code,
      'Form reactivated as draft',
    );
  }

  /**
   * Copies an inactive form template into a new draft (new id), leaving the
   * source row inactive. Title gets a ` (Copy)` suffix.
   */
  async copy(
    id: string,
    session: UserSession,
  ): Promise<SaveFormTemplateResponseDto> {
    const source = await this.getById(id);
    if (source.status !== 'inactive') {
      throw new BadRequestException('Only inactive forms can be copied');
    }

    const baseTitle = source.title.trim() || 'Untitled form';
    const title = baseTitle.endsWith(' (Copy)')
      ? baseTitle
      : `${baseTitle} (Copy)`;

    const saved = await this.save(
      {
        title,
        description: source.description,
        form_type: source.form_type,
        status: 'draft',
        schema: source.schema as SaveFormTemplateRequestDto['schema'],
      },
      session,
    );
    saved.message = 'Form copied to Working as a draft.';
    return saved;
  }

  /**
   * Soft-deletes a form template by setting `isActive` to `false`.
   *
   * @param id - Form template UUID.
   * @param session - Authenticated session used to resolve `updatedBy`.
   * @returns {@link DeleteFormTemplateResponseDto} confirmation payload.
   * @throws NotFoundException when the template does not exist or is already inactive.
   */
  async delete(
    id: string,
    session: UserSession,
  ): Promise<DeleteFormTemplateResponseDto> {
    const existing = await this.db.formTemplate.findFirst({
      where: { id, isActive: true },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Form template not found');
    }

    const actorId = await this.resolveActorId(session);
    // Soft-delete: formSubmissions FK is ON DELETE RESTRICT
    await this.db.formTemplate.update({
      where: { id },
      data: { isActive: false, updatedBy: actorId },
    });

    const response = new DeleteFormTemplateResponseDto();
    response.ok = true;
    response.id = id;
    response.message = 'Form deleted';
    return response;
  }

  /**
   * Creates or updates a form template (draft or published) inside a transaction.
   *
   * @param dto - Save payload (title, schema, form_type, status).
   * @param session - Authenticated session used to resolve actor UUID.
   * @param templateId - When set, updates that template; otherwise creates a new one.
   * @returns {@link SaveFormTemplateResponseDto} saved template summary and message.
   * @throws BadRequestException when request validation fails or form type is unknown.
   * @throws NotFoundException when updating a missing or inactive template.
   */
  async save(
    dto: SaveFormTemplateRequestDto,
    session: UserSession,
    templateId?: string,
  ): Promise<SaveFormTemplateResponseDto> {
    this.validateRequest(dto);

    const actorId = await this.resolveActorId(session);
    const formTypeCode = resolveFormTypeCode(dto.schema, dto.form_type);
    const dbStatus = dto.status === 'published' ? 'published' : dto.status === 'submitted' ? 'submitted' : 'draft';
    const settings = mapTemplateSettings(dto.schema.settings);

    return this.db.$transaction(async (tx) => {
      const formType = await this.findFormType(tx, formTypeCode);

      if (templateId != null) {
        return this.updateTemplate(
          tx,
          templateId,
          dto,
          formType,
          dbStatus,
          settings,
          actorId,
        );
      }

      return this.createTemplate(
        tx,
        dto,
        formType,
        dbStatus,
        settings,
        actorId,
      );
    });
  }

  /**
   * Validates required save-form fields before persistence.
   *
   * @param dto - Incoming save request.
   * @throws BadRequestException when title, fields, status, or form_type are invalid.
   */
  private validateRequest(dto: SaveFormTemplateRequestDto): void {
    if (!dto.title?.trim()) {
      throw new BadRequestException('Title is required');
    }
    if (!dto.schema?.fields?.length) {
      throw new BadRequestException('Add at least one field');
    }
    if (dto.status !== 'draft' && dto.status !== 'published' && dto.status !== 'submitted') {
      throw new BadRequestException('Status must be draft, submitted or published');
    }
    if (!dto.form_type?.trim()) {
      throw new BadRequestException('form_type is required');
    }
  }

  /**
   * Resolves `userProfiles.id` for audit columns from the Better Auth session.
   *
   * @param session - Authenticated Better Auth session.
   * @returns Profile UUID, or {@link SYSTEM_USER_ID} when no matching profile exists.
   */
  private async resolveActorId(session: UserSession): Promise<string> {
    // auth.user.id is better-auth nanoid, not userProfiles UUID — resolve by email until linked
    const email = session.user.email?.trim();
    if (email) {
      const profile = await this.db.userProfile.findFirst({
        where: { email, isActive: true },
        select: { id: true },
      });
      if (profile) return profile.id;
    }
    return SYSTEM_USER_ID;
  }

  /**
   * Looks up an active form type by code within a transaction.
   *
   * @param tx - Prisma transaction client.
   * @param code - Form type code (e.g. `contract`).
   * @returns Form type `id` and `code`.
   * @throws BadRequestException when the code is unknown or inactive.
   */
  private async findFormType(tx: Tx, code: string) {
    const formType = await tx.formType.findFirst({
      where: { code, isActive: true },
      select: { id: true, code: true },
    });
    if (!formType) {
      throw new BadRequestException(`Unknown form type code: ${code}`);
    }
    return formType;
  }

  /**
   * Maps mapper settings into Prisma `formTemplate` column values.
   *
   * @param settings - Normalized settings from {@link mapTemplateSettings}.
   * @returns Partial template create/update data for layout and message columns.
   */
  private buildTemplateSettingsData(
    settings: ReturnType<typeof mapTemplateSettings>,
  ) {
    return {
      layoutMode: settings.layoutMode,
      columnCount: settings.columnCount,
      canvasWidth: settings.canvasWidth,
      canvasHeight: settings.canvasHeight,
      canvasScale: settings.canvasScale,
      snapToGrid: settings.snapToGrid,
      loadingText: settings.loadingText,
      successTitle: settings.successTitle,
      successMessage: settings.successMessage,
      cancelConfirm: settings.cancelConfirm,
      errorTitle: settings.errorTitle,
      errorMessage: settings.errorMessage,
      resetConfirm: settings.resetConfirm,
      validationMessage: settings.validationMessage,
    };
  }

  /**
   * Inserts a new form template and its field graph.
   *
   * @param tx - Prisma transaction client.
   * @param dto - Save request payload.
   * @param formType - Resolved form type row.
   * @param dbStatus - Template status (`draft` or `published`).
   * @param settings - Mapped layout/message settings.
   * @param actorId - `userProfiles` UUID for `createdBy` / `updatedBy`.
   * @returns {@link SaveFormTemplateResponseDto} created template summary.
   */
  private async createTemplate(
    tx: Tx,
    dto: SaveFormTemplateRequestDto,
    formType: { id: string; code: string },
    dbStatus: 'draft' | 'submitted' | 'published',
    settings: ReturnType<typeof mapTemplateSettings>,
    actorId: string,
  ): Promise<SaveFormTemplateResponseDto> {
    const formCode = buildFormCode(dto.title, dto.form_code);

    const template = await tx.formTemplate.create({
      data: {
        formTypeId: formType.id,
        title: dto.title.trim(),
        formCode,
        description: dto.description?.trim() || null,
        version: 1,
        status: dbStatus,
        ...this.buildTemplateSettingsData(settings),
        createdBy: actorId,
        updatedBy: actorId,
      },
      select: {
        id: true,
        formCode: true,
        title: true,
        status: true,
        version: true,
        formTypeId: true,
      },
    });

    await this.replaceTemplateGraph(
      tx,
      template.id,
      dto.schema.fields,
      actorId,
    );

    // await this.ensureSingleActivePublishedTemplate(
    //   tx,
    //   formType,
    //   dbStatus,
    //   template.id,
    //   actorId,
    // );

    return this.buildResponse(
      template,
      formType.code,
      this.saveMessage(dbStatus, false, formType.code),
    );
  }

  /**
   * Updates template metadata and replaces the active field graph on the same id.
   * Prior active fields are soft-retired (not hard-deleted) so submission FKs stay valid.
   *
   * @param tx - Prisma transaction client.
   * @param templateId - Existing form template UUID.
   * @param dto - Save request payload.
   * @param formType - Resolved form type row.
   * @param dbStatus - Template status (`draft` or `published`).
   * @param settings - Mapped layout/message settings.
   * @param actorId - `userProfiles` UUID for `updatedBy`.
   * @returns {@link SaveFormTemplateResponseDto} updated template summary.
   * @throws NotFoundException when the template does not exist or is inactive.
   */
  private async updateTemplate(
    tx: Tx,
    templateId: string,
    dto: SaveFormTemplateRequestDto,
    formType: { id: string; code: string },
    dbStatus: 'draft' | 'submitted' | 'published',
    settings: ReturnType<typeof mapTemplateSettings>,
    actorId: string,
  ): Promise<SaveFormTemplateResponseDto> {
    const existing = await tx.formTemplate.findFirst({
      where: { id: templateId, isActive: true },
      select: {
        id: true,
        formCode: true,
        title: true,
        status: true,
        version: true,
        formTypeId: true,
      },
    });
    if (!existing) {
      throw new NotFoundException('Form template not found');
    }

    const nextVersion =
      dbStatus === 'published' && existing.status === 'published'
        ? existing.version + 1
        : existing.version;

    const template = await tx.formTemplate.update({
      where: { id: templateId },
      data: {
        formTypeId: formType.id,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        version: nextVersion,
        status: dbStatus,
        ...this.buildTemplateSettingsData(settings),
        updatedBy: actorId,
      },
      select: {
        id: true,
        formCode: true,
        title: true,
        status: true,
        version: true,
        formTypeId: true,
      },
    });

    // Soft-retire prior fields so submission/workflow FKs (ON DELETE RESTRICT) stay valid.
    await this.retireActiveTemplateGraph(tx, templateId, actorId);

    await this.replaceTemplateGraph(
      tx,
      template.id,
      dto.schema.fields,
      actorId,
    );

    // await this.ensureSingleActivePublishedTemplate(
    //   tx,
    //   formType,
    //   dbStatus,
    //   template.id,
    //   actorId,
    // );

    return this.buildResponse(
      template,
      formType.code,
      this.saveMessage(dbStatus, true, formType.code),
    );
  }

  /**
   * Soft-deactivates the current field graph without hard-deleting field rows.
   *
   * Submissions / workflow conditions use ON DELETE RESTRICT on `formFields`, so
   * `deleteMany` fails after a form has been used. Options are hard-deleted
   * (response option refs are ON DELETE SET NULL) before the new graph is
   * inserted on the same template.
   */
  private async retireActiveTemplateGraph(
    tx: Tx,
    templateId: string,
    actorId: string,
  ): Promise<void> {
    const activeFields = await tx.formField.findMany({
      where: { formTemplateId: templateId, isActive: true },
      select: { id: true },
    });
    if (activeFields.length === 0) return;

    const fieldIds = activeFields.map((field) => field.id);

    await tx.fieldDependency.deleteMany({
      where: { formTemplateId: templateId },
    });
    await tx.fieldSetValueRule.deleteMany({
      where: { formTemplateId: templateId },
    });
    await tx.formFieldInputOption.deleteMany({
      where: { formField: { formTemplateId: templateId } },
    });
    await tx.formField.updateMany({
      where: { id: { in: fieldIds } },
      data: { isActive: false, updatedBy: actorId },
    });
  }

  /**
   * For published forms (except `questionnaire`), keeps only this template active
  /**
   * Builds Prisma create input for a single `formFields` row.
   *
   * @param templateId - Parent form template UUID.
   * @param mapped - Field row from {@link mapFieldRow}.
   * @param actorId - `userProfiles` UUID for audit columns.
   * @returns {@link Prisma.FormFieldUncheckedCreateInput} create payload.
   */
  private buildFieldCreateData(
    templateId: string,
    mapped: ReturnType<typeof mapFieldRow>,
    actorId: string,
  ): Prisma.FormFieldUncheckedCreateInput {
    return {
      formTemplateId: templateId,
      type: mapped.type,
      label: mapped.label,
      fieldKey: mapped.fieldKey,
      required: mapped.required,
      sortOrder: mapped.sortOrder,
      placeholder: mapped.placeholder,
      helpText: mapped.helpText,
      readOnly: mapped.readOnly,
      showInList: mapped.showInList,
      businessLogic: mapped.businessLogic,
      defaultValue: mapped.defaultValue,
      labelColor: mapped.labelColor,
      valueColor: mapped.valueColor,
      optionLayout: mapped.optionLayout,
      colSpan: mapped.colSpan,
      fieldAlign: mapped.fieldAlign,
      minLength: mapped.minLength,
      maxLength: mapped.maxLength,
      minValue: mapped.minValue,
      maxValue: mapped.maxValue,
      stepValue: mapped.stepValue,
      dateFormat: mapped.dateFormat,
      timestampFormat: mapped.timestampFormat,
      defaultCountryIso: mapped.defaultCountryIso,
      currencyCode: mapped.currencyCode,
      x: mapped.x,
      y: mapped.y,
      width: mapped.width,
      height: mapped.height,
      accept: mapped.accept,
      maxSizeMb: mapped.maxSizeMb,
      multipleFiles: mapped.multipleFiles,
      termsText: mapped.termsText,
      action: mapped.action,
      variant: mapped.variant,
      subtitle: mapped.subtitle,
      metaText: mapped.metaText,
      imageUrl: mapped.imageUrl,
      bannerColor: mapped.bannerColor,
      bannerVariant: mapped.bannerVariant,
      requireValid: mapped.requireValid,
      redirectLink: mapped.redirectLink,
      lookupSelection: mapped.lookupSelection,
      createdBy: actorId,
      updatedBy: actorId,
    };
  }

  /**
   * Inserts fields, options, visibility dependencies, and set-value rules.
   *
   * Two passes: create fields (and map client ids → DB ids), then rules that reference those ids.
   *
   * @param tx - Prisma transaction client.
   * @param templateId - Parent form template UUID.
   * @param fields - Client schema fields from the save request.
   * @param actorId - `userProfiles` UUID for audit columns.
   */
  private async replaceTemplateGraph(
    tx: Tx,
    templateId: string,
    fields: SaveFormTemplateRequestDto['schema']['fields'],
    actorId: string,
  ): Promise<void> {
    const clientFieldIdToDbId = new Map<string, string>();

    for (let index = 0; index < fields.length; index++) {
      const field = fields[index];
      const mapped = mapFieldRow(field, index);
      const insertedField = await tx.formField.create({
        data: this.buildFieldCreateData(templateId, mapped, actorId),
        select: { id: true },
      });

      clientFieldIdToDbId.set(field.id, insertedField.id);

      const options = getOptionItems(field);
      if (options.length > 0) {
        await tx.formFieldInputOption.createMany({
          data: options.map((option, optionIndex) => ({
            formFieldId: insertedField.id,
            optionValue: option.value,
            optionLabel: option.label?.trim() || option.value,
            displayOrder: optionIndex,
            isDefault: optionIndex === 0,
            createdBy: actorId,
            updatedBy: actorId,
          })),
        });
      }
    }

    for (const field of fields) {
      const targetFieldId = clientFieldIdToDbId.get(field.id);
      if (targetFieldId == null) continue;

      const dependencies = field.showWhen ?? [];
      if (dependencies.length > 0) {
        const dependencyRows: Prisma.FieldDependencyCreateManyInput[] = [];
        for (let depIndex = 0; depIndex < dependencies.length; depIndex++) {
          const dep = dependencies[depIndex];
          const sourceFieldId = clientFieldIdToDbId.get(dep.fieldId);
          if (sourceFieldId == null) continue;
          dependencyRows.push({
            formTemplateId: templateId,
            fieldId: targetFieldId,
            sourceFieldId,
            operator: dep.operator,
            value: dep.value ?? '',
            sortOrder: depIndex,
            createdBy: actorId,
            updatedBy: actorId,
          });
        }
        if (dependencyRows.length > 0) {
          await tx.fieldDependency.createMany({ data: dependencyRows });
        }
      }

      const setValueRules = field.setValueWhen ?? [];
      for (let ruleIndex = 0; ruleIndex < setValueRules.length; ruleIndex++) {
        const rule = setValueRules[ruleIndex];
        const insertedRule = await tx.fieldSetValueRule.create({
          data: {
            formTemplateId: templateId,
            fieldId: targetFieldId,
            ruleValue: rule.value,
            sortOrder: ruleIndex,
            createdBy: actorId,
            updatedBy: actorId,
          },
          select: { id: true },
        });

        const conditionRows: Prisma.FieldSetValueRuleConditionCreateManyInput[] =
          [];
        for (let condIndex = 0; condIndex < rule.when.length; condIndex++) {
          const condition = rule.when[condIndex];
          const sourceFieldId = clientFieldIdToDbId.get(condition.fieldId);
          if (sourceFieldId == null) continue;
          conditionRows.push({
            ruleId: insertedRule.id,
            fieldId: sourceFieldId,
            operator: condition.operator,
            value: condition.value ?? '',
            sortOrder: condIndex,
            createdBy: actorId,
            updatedBy: actorId,
          });
        }
        if (conditionRows.length > 0) {
          await tx.fieldSetValueRuleCondition.createMany({
            data: conditionRows,
          });
        }
      }
    }
  }

  /**
   * User-facing save success message for form template create/update.
   */
  private saveMessage(
    dbStatus: 'draft' | 'submitted' | 'published',
    isUpdate: boolean,
    formTypeCode?: string,
  ): string {
    if (dbStatus === 'published') {
      return formTypeCode === 'questionnaire'
        ? 'Questionnaire form published'
        : 'Form published';
    }
    if (dbStatus === 'submitted') {
      return isUpdate
        ? 'Form is ready for a workflow.'
        : 'Form marked ready. Create a workflow to make it active.';
    }
    return isUpdate ? 'Draft updated.' : 'Draft saved.';
  }

  /**
   * Builds the save API response DTO from a template row.
   *
   * @param template - Selected template columns after create/update.
   * @param formTypeCode - Form type code string.
   * @param message - Success message (`Draft saved` or `Form published`).
   * @returns {@link SaveFormTemplateResponseDto} response payload.
   */
  private buildResponse(
    template: {
      id: string;
      formCode: string;
      title: string;
      status: string;
      version: number;
      formTypeId: string;
    },
    formTypeCode: string,
    message: string,
  ): SaveFormTemplateResponseDto {
    const response = new SaveFormTemplateResponseDto();
    response.id = template.id;
    response.formCode = template.formCode;
    response.title = template.title;
    response.status = template.status === 'published' ? 'published' : template.status === 'submitted' ? 'submitted' : 'draft';
    response.version = template.version;
    response.formTypeId = template.formTypeId;
    response.formTypeCode = formTypeCode;
    response.message = message;
    return response;
  }
}
