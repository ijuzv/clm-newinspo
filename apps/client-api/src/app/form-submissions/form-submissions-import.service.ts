import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PrismaService } from '@clm/client-database';
import { FORM_SUBMISSION_SOURCE, FORM_SUBMISSION_STATUS } from '@clm/workflow';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { SELECTABLE_DEPARTMENT } from '../common/constants.js';
import { counterpartySignTypeFromSignatureFormat } from '../common/counterparty-sign.constants.js';
import { promoteSubmissionToContractRepository } from '../contract-management/promote-submission-to-contract-repository.js';
import { ScheduledJobsService } from '../scheduled-jobs/scheduled-jobs.service.js';
import { allocateFormSubmissionsCode } from './allocate-form-submissions-code.js';
import type {
  ImportContractRowResultDto,
  ImportContractsDto,
  ImportContractsResultDto,
  ImportContractsValidateResponseDto,
  ImportContractSheetRowDto,
} from './dto/form-submission-import.dto.js';
import type { SaveFormSubmissionRequestDto } from './dto/request/save-form-submission.request.dto.js';
import {
  ATTACHMENT_KIND,
  persistFormSubmissionAttachmentsAndMaybeGenerateMsa,
} from './file-attachments.helper.js';
import {
  hasMsaUploadPath,
  isImportableField,
  isStartOnOrBeforeEnd,
  isValidImportTargetStatus,
  isValidMsaProvide,
  MAX_CONTRACT_IMPORT_ROWS,
  msaDocumentsNeededFromProvide,
  normalizeMsaProvide,
  resolveImportTargetStatus,
  STALE_IMPORT_TEMPLATE_MESSAGE,
} from './form-submissions-import.rules.js';
import {
  mapPayloadToResponseRows,
  type FieldForMapping,
} from './form-submissions.value.mapper.js';

type Tx = Prisma.TransactionClient;
type ImportField = FieldForMapping & { required?: boolean | null };

const SYSTEM_USER_ID = '019f5ebf-45e2-7b54-baa6-ebbee44e6e59';

function asTrimmed(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'object') return '';
  return String(value).trim();
}

function lookupCode(value: unknown): string {
  if (value == null || value === '') return '';
  if (typeof value === 'object' && !Array.isArray(value) && 'code' in value) {
    return String((value as { code?: unknown }).code ?? '').trim();
  }
  return asTrimmed(value);
}

function payloadValue(
  payload: Record<string, unknown>,
  field: FieldForMapping,
): unknown {
  const key = field.fieldKey?.trim() || field.id;
  if (payload[key] !== undefined) return payload[key];
  return payload[field.id];
}

function isFilled(field: FieldForMapping, payload: Record<string, unknown>): boolean {
  const value = payloadValue(payload, field);
  if (value == null || value === '') return false;
  if (field.type === 'daterange' && typeof value === 'object') {
    const range = value as { from?: unknown; to?: unknown };
    return Boolean(asTrimmed(range.from) && asTrimmed(range.to));
  }
  if (field.type === 'currency' && typeof value === 'object') {
    return Boolean(asTrimmed((value as { amount?: unknown }).amount));
  }
  if (typeof value === 'object' && !Array.isArray(value)) {
    return Boolean(lookupCode(value));
  }
  return Boolean(asTrimmed(value));
}

function buildImportSaveDto(
  formTemplateId: string,
  payload: Record<string, unknown>,
  vendorCode: string,
  item: ImportContractSheetRowDto,
  needed: 'yes' | 'no' | undefined,
): SaveFormSubmissionRequestDto {
  const dto: SaveFormSubmissionRequestDto = {
    formTemplateId,
    payload,
    vendorCode,
    contractValue: item.contractValue,
  };
  if (needed === 'yes' || needed === 'no') {
    dto.msaDocumentsNeeded = needed;
  }
  const msa = item.msaDocument?.find((m) => m.path?.trim());
  if (needed === 'no' && msa?.path?.trim()) {
    dto.msaDocument = item.msaDocument;
    dto.attachments = [
      {
        fileKey: msa.path.trim(),
        kind: ATTACHMENT_KIND.msa,
        fieldKey: 'msa_document',
        originalFileName: msa.name ?? undefined,
        contentType: msa.type ?? 'application/pdf',
        sizeBytes: msa.size ?? undefined,
      },
    ];
  }
  return dto;
}

function hasMsaUploadInImportItem(item: ImportContractSheetRowDto): boolean {
  return (
    hasMsaUploadPath(item.msaDocument) ||
    Boolean(
      item.attachments?.some(
        (a) => a.kind === ATTACHMENT_KIND.msa && a.fileKey?.trim(),
      ),
    )
  );
}

@Injectable()
export class FormSubmissionsImportService {
  constructor(
    private readonly db: PrismaService,
    private readonly scheduledJobActionSync: ScheduledJobsService,
  ) {}

  async validate(
    body: ImportContractsDto,
  ): Promise<ImportContractsValidateResponseDto> {
    const { fields } = await this.loadPublishedContractTemplate(
      body.formTemplateId,
    );
    const items = this.normalizeItems(body);
    const rows = await this.validateRows(items, fields);
    const errorCount = rows.filter((r) => r.errors.length > 0).length;
    return { valid: errorCount === 0, errorCount, rows };
  }

  async import(
    body: ImportContractsDto,
    session: UserSession,
  ): Promise<ImportContractsResultDto> {
    const actor = await this.resolveActor(session);
    const { templateId, fields } = await this.loadPublishedContractTemplate(
      body.formTemplateId,
    );
    const items = this.normalizeItems(body);
    const rows = await this.validateRows(items, fields);
    const errorCount = rows.filter((r) => r.errors.length > 0).length;
    if (errorCount > 0) {
      return {
        success: false,
        created: 0,
        valid: false,
        errorCount,
        rows,
        message: 'Import blocked: fix validation errors first.',
      };
    }

    const promotedIds: string[] = [];
    const created = await this.db.$transaction(async (tx) => {
      let n = 0;
      for (const item of items) {
        const promotedId = await this.createCompletedRow(
          tx,
          templateId,
          fields,
          item,
          actor,
        );
        if (promotedId) promotedIds.push(promotedId);
        n += 1;
      }
      return n;
    });

    for (const id of promotedIds) {
      this.scheduledJobActionSync.afterContractPromoted(id);
    }

    return {
      success: true,
      created,
      valid: true,
      errorCount: 0,
      rows,
      message: `Imported ${created} contract(s)`,
    };
  }

  private normalizeItems(body: ImportContractsDto): ImportContractSheetRowDto[] {
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      throw new BadRequestException('At least one contract row is required.');
    }
    if (items.length > MAX_CONTRACT_IMPORT_ROWS) {
      throw new BadRequestException(
        `At most ${MAX_CONTRACT_IMPORT_ROWS} rows can be imported at once.`,
      );
    }
    return items;
  }

  private async loadPublishedContractTemplate(formTemplateId: string): Promise<{
    templateId: string;
    fields: ImportField[];
  }> {
    const id = formTemplateId?.trim();
    if (!id) {
      throw new BadRequestException('formTemplateId is required');
    }

    const formType = await this.db.formType.findFirst({
      where: { code: 'contract', isActive: true },
      select: { id: true },
    });
    if (!formType) {
      throw new BadRequestException('Contract form type is not available');
    }

    const template = await this.db.formTemplate.findFirst({
      where: {
        formTypeId: formType.id,
        isActive: true,
        status: 'published',
      },
      orderBy: { title: 'asc' },
      select: {
        id: true,
        fields: {
          where: { isActive: true },
          select: {
            id: true,
            type: true,
            fieldKey: true,
            label: true,
            currencyCode: true,
            required: true,
            businessLogic: true,
            inputOptions: {
              where: { isActive: true },
              select: { id: true, optionValue: true },
            },
          },
        },
      },
    });
    if (!template) {
      throw new NotFoundException(
        'Published contract form template not found. Download a new template.',
      );
    }
    if (template.id !== id) {
      throw new BadRequestException(STALE_IMPORT_TEMPLATE_MESSAGE);
    }
    return { templateId: template.id, fields: template.fields };
  }

  private async validateRows(
    items: ImportContractSheetRowDto[],
    fields: ImportField[],
  ): Promise<ImportContractRowResultDto[]> {
    const rows: ImportContractRowResultDto[] = items.map((item, index) => {
      const row = index + 2;
      const errors: string[] = [];
      const payload =
        item.payload && typeof item.payload === 'object' ? item.payload : {};
      const vendorCode = item.vendorCode?.trim() || lookupCode(
        payloadValue(
          payload,
          fields.find((f) => f.type === 'vendor') ?? {
            id: '',
            type: 'vendor',
            fieldKey: 'vendor',
            currencyCode: null,
            inputOptions: [],
          },
        ),
      );
      if (!vendorCode) errors.push('Vendor is required.');

      const end =
        item.contractEndDate?.trim().slice(0, 10) ||
        this.dateFromPayload(fields, payload, 'to');
      const start =
        item.contractStartDate?.trim().slice(0, 10) ||
        this.dateFromPayload(fields, payload, 'from');
      if (!start) errors.push('Contract start date is required.');
      if (!end) errors.push('Contract end date is required.');
      if (end && start && !isStartOnOrBeforeEnd(start, end)) {
        errors.push('Contract start date cannot be after end date.');
      }

      const provide = normalizeMsaProvide(
        payloadValue(
          payload,
          fields.find(
            (f) =>
              f.fieldKey === 'msa_provide' || f.id === 'def-msa-provide',
          ) ?? {
            id: 'def-msa-provide',
            type: 'radio',
            fieldKey: 'msa_provide',
            currencyCode: null,
            inputOptions: [],
          },
        ) ?? payload.msa_provide,
      );
      if (!isValidMsaProvide(provide)) {
        errors.push(
          'MSA provide must be Upload manually, Generate from the system, or blank.',
        );
      }
      const needed =
        msaDocumentsNeededFromProvide(provide) ??
        (item.msaDocumentsNeeded === 'yes' || item.msaDocumentsNeeded === 'no'
          ? item.msaDocumentsNeeded
          : undefined);
      if (needed === 'no' && !hasMsaUploadInImportItem(item)) {
        errors.push(
          'MSA document is required when Upload manually is selected.',
        );
      }
      if (needed !== 'no' && hasMsaUploadInImportItem(item)) {
        errors.push(
          'MSA file is only allowed when Upload manually is selected.',
        );
      }
      if (!isValidImportTargetStatus(item.targetStatus)) {
        errors.push('Target status must be Completed or Executed.');
      }

      for (const field of fields) {
        if (!isImportableField(field)) continue;
        if (
          field.fieldKey === 'msa_provide' ||
          field.id === 'def-msa-provide'
        ) {
          continue;
        }
        if (!field.required) {
          continue;
        }
        if (!isFilled(field, payload)) {
          errors.push(
            `${field.label?.trim() || field.fieldKey || field.id} is required.`,
          );
        }
      }

      return { row, errors };
    });

    const vendorCodes = [
      ...new Set(
        items
          .map((item) => item.vendorCode?.trim())
          .filter((c): c is string => Boolean(c)),
      ),
    ];
    const deptCodes = [
      ...new Set(
        items
          .map((item) => item.departmentCode?.trim())
          .filter((c): c is string => Boolean(c)),
      ),
    ];
    const requestorIds = [
      ...new Set(
        items
          .map((item) => item.requestorUserId?.trim())
          .filter((c): c is string => Boolean(c)),
      ),
    ];

    const [vendors, departments, requestors] = await Promise.all([
      vendorCodes.length
        ? this.db.organisations.findMany({
            where: {
              isActive: true,
              OR: vendorCodes.map((code) => ({
                organisationCode: { equals: code, mode: 'insensitive' },
              })),
            },
            select: { organisationCode: true },
          })
        : Promise.resolve([]),
      deptCodes.length
        ? this.db.department.findMany({
            where: {
              isActive: true,
              ...SELECTABLE_DEPARTMENT,
              OR: deptCodes.map((code) => ({
                code: { equals: code, mode: 'insensitive' },
              })),
            },
            select: { code: true },
          })
        : Promise.resolve([]),
      requestorIds.length
        ? this.db.userProfile.findMany({
            where: { id: { in: requestorIds }, isActive: true },
            select: { id: true },
          })
        : Promise.resolve([]),
    ]);

    const vendorSet = new Set(
      vendors.map((v) => v.organisationCode.toLowerCase()),
    );
    const deptSet = new Set(departments.map((d) => d.code.toLowerCase()));
    const requestorSet = new Set(requestors.map((u) => u.id));

    items.forEach((item, i) => {
      const vendorCode = item.vendorCode?.trim();
      if (vendorCode && !vendorSet.has(vendorCode.toLowerCase())) {
        rows[i].errors.push(`Unknown vendor: ${vendorCode}`);
      }
      const deptCode = item.departmentCode?.trim();
      if (deptCode && !deptSet.has(deptCode.toLowerCase())) {
        rows[i].errors.push(`Unknown department: ${deptCode}`);
      }
      const requestorId = item.requestorUserId?.trim();
      if (requestorId && !requestorSet.has(requestorId)) {
        rows[i].errors.push('Requestor was not found or is inactive.');
      }
    });

    return rows;
  }

  private dateFromPayload(
    fields: ImportField[],
    payload: Record<string, unknown>,
    part: 'from' | 'to',
  ): string {
    const field = fields.find(
      (f) =>
        f.type === 'daterange' &&
        (f.fieldKey === 'contract_dates' || f.id === 'def-contract-dates'),
    );
    if (!field) return '';
    const value = payloadValue(payload, field);
    if (value && typeof value === 'object') {
      return asTrimmed((value as { from?: unknown; to?: unknown })[part]).slice(
        0,
        10,
      );
    }
    return '';
  }

  private async createCompletedRow(
    tx: Tx,
    formTemplateId: string,
    fields: ImportField[],
    item: ImportContractSheetRowDto,
    actor: {
      id: string;
      name: string;
      email: string;
    },
  ): Promise<string | null> {
    const requestor = await this.resolveRequestor(tx, item, actor);
    const payload = this.stampImportPayload(item.payload ?? {}, requestor);
    const vendorCode =
      item.vendorCode?.trim() ||
      lookupCode(
        payloadValue(
          payload,
          fields.find((f) => f.type === 'vendor') ?? {
            id: '',
            type: 'vendor',
            fieldKey: 'vendor',
            currencyCode: null,
            inputOptions: [],
          },
        ),
      );
    const vendorId = await this.resolveVendorId(tx, vendorCode);
    const departmentId = await this.resolveDepartmentId(
      tx,
      item.departmentCode,
      actor.id,
    );

    const amount = item.contractValue?.amount;
    const amountStr =
      amount === undefined || amount === null ? '' : String(amount).trim();
    const budgetValue =
      amountStr === '' || Number.isNaN(Number(amountStr))
        ? null
        : new Prisma.Decimal(amountStr);

    const start =
      item.contractStartDate?.trim().slice(0, 10) ||
      this.dateFromPayload(fields, payload, 'from');
    const end =
      item.contractEndDate?.trim().slice(0, 10) ||
      this.dateFromPayload(fields, payload, 'to');

    const responseRows = mapPayloadToResponseRows(fields, payload, actor.id);
    const formSubmissionsCode = await allocateFormSubmissionsCode(tx);
    const counterpartySignType = counterpartySignTypeFromSignatureFormat(
      'manual',
    );
    const provide = normalizeMsaProvide(
      payload.msa_provide ??
        payloadValue(
          payload,
          fields.find(
            (f) =>
              f.fieldKey === 'msa_provide' || f.id === 'def-msa-provide',
          ) ?? {
            id: 'def-msa-provide',
            type: 'radio',
            fieldKey: 'msa_provide',
            currencyCode: null,
            inputOptions: [],
          },
        ),
    );
    const needed =
      msaDocumentsNeededFromProvide(provide) ??
      (item.msaDocumentsNeeded === 'yes' || item.msaDocumentsNeeded === 'no'
        ? item.msaDocumentsNeeded
        : undefined);
    const targetStatus = resolveImportTargetStatus(item.targetStatus);
    const executed = targetStatus === FORM_SUBMISSION_STATUS.EXECUTED;
    const now = new Date();

    const created = await tx.formSubmission.create({
      data: {
        formTemplateId,
        vendorId,
        status: executed
          ? FORM_SUBMISSION_STATUS.EXECUTED
          : FORM_SUBMISSION_STATUS.COMPLETED,
        departmentId,
        formSubmissionsCode,
        createdBy: actor.id,
        updatedBy: actor.id,
        createdSource: FORM_SUBMISSION_SOURCE.EXCEL_IMPORT,
        requestorName: requestor.name,
        requestorEmail: requestor.email,
        contractStartDate: start ? new Date(start) : null,
        contractEndDate: end ? new Date(end) : null,
        budgetCurrency: item.contractValue?.currency?.trim() || null,
        budgetValue,
        msaDocumentGenerated: needed === 'yes',
        counterPartySignRequired: true,
        counterpartySignType,
        ...(executed
          ? {
              counterpartySignStatus: 'completed',
              counterpartySignCompletedAt: now,
            }
          : {}),
        responses: { create: responseRows },
      },
      select: { id: true },
    });

    if (needed === 'yes' || needed === 'no') {
      await persistFormSubmissionAttachmentsAndMaybeGenerateMsa({
        tx,
        db: this.db,
        submissionId: created.id,
        dto: buildImportSaveDto(
          formTemplateId,
          payload,
          vendorCode,
          item,
          needed,
        ),
        fields,
        actorId: actor.id,
        isSubmit: true,
      });
    }

    if (!executed) return null;

    const promoted = await promoteSubmissionToContractRepository(tx, {
      submissionId: created.id,
      actorId: actor.id,
    });
    if (!promoted) {
      throw new BadRequestException(
        'Failed to add executed contract to the repository.',
      );
    }
    return promoted.created ? promoted.id : null;
  }

  private stampImportPayload(
    incoming: Record<string, unknown>,
    requestor: { name: string; email: string },
  ): Record<string, unknown> {
    return {
      ...incoming,
      requestor_name: requestor.name,
      requestor_email: requestor.email,
      counterparty_signature_required: 'yes',
      signature_method: 'manual',
    };
  }

  private async resolveRequestor(
    tx: Tx,
    item: ImportContractSheetRowDto,
    actor: { name: string; email: string },
  ): Promise<{ name: string; email: string }> {
    const id = item.requestorUserId?.trim();
    if (!id) {
      return {
        name: item.requestorName?.trim() || actor.name,
        email: item.requestorEmail?.trim() || actor.email,
      };
    }
    const profile = await tx.userProfile.findFirst({
      where: { id, isActive: true },
      select: { firstName: true, lastName: true, email: true },
    });
    if (!profile) {
      return {
        name: item.requestorName?.trim() || actor.name,
        email: item.requestorEmail?.trim() || actor.email,
      };
    }
    return {
      name: `${profile.firstName} ${profile.lastName}`.trim(),
      email: profile.email,
    };
  }

  private async resolveVendorId(tx: Tx, vendorCode: string): Promise<string> {
    const code = vendorCode.trim();
    const org = await tx.organisations.findFirst({
      where: {
        isActive: true,
        organisationCode: { equals: code, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (!org) {
      throw new BadRequestException(`Unknown vendor code: ${code}`);
    }
    return org.id;
  }

  private async resolveDepartmentId(
    tx: Tx,
    departmentCode: string | undefined,
    actorId: string,
  ): Promise<string | null> {
    const code = departmentCode?.trim();
    if (code) {
      const dept = await tx.department.findFirst({
        where: { isActive: true, code: { equals: code, mode: 'insensitive' } },
        select: { id: true },
      });
      if (!dept) {
        throw new BadRequestException(`Unknown department code: ${code}`);
      }
      return dept.id;
    }
    const mapping = await tx.userMapping.findFirst({
      where: { userId: actorId, isActive: true },
      orderBy: { effectiveFrom: 'desc' },
      select: { departmentId: true },
    });
    return mapping?.departmentId ?? null;
  }

  private async resolveActor(session: UserSession): Promise<{
    id: string;
    name: string;
    email: string;
  }> {
    const email = session.user.email?.trim();
    const sessionName = session.user.name?.trim() || '';
    if (email) {
      const profile = await this.db.userProfile.findFirst({
        where: { email, isActive: true },
        select: { id: true, firstName: true, lastName: true, email: true },
      });
      if (profile) {
        return {
          id: profile.id,
          name: `${profile.firstName} ${profile.lastName}`.trim() || sessionName,
          email: profile.email,
        };
      }
    }
    return {
      id: SYSTEM_USER_ID,
      name: sessionName,
      email: email || '',
    };
  }
}
