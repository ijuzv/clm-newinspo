import { Injectable } from '@nestjs/common';
import { hashPassword } from 'better-auth/crypto';
import { PrismaService } from '@clm/client-database';
import type { Prisma } from '@clm/client-database';
import { ROLE_CODES, VENDOR_DEFAULT_PASSWORD } from '../common/constants.js';
import { ApiError, newId } from '../user-management/common/api-error.js';
import { VendorOnboardNotificationService } from '../welcome-notifications/vendor-onboard-notification.service.js';
import { NdaNotificationService } from './nda-notification.service.js';
import { shouldNotifyVendorNdaUpload } from './nda-notification-decision.js';
import { parseOrganisationCode } from './organisation-code.js';
import { tryPresignedDownloadUrl } from '../common/s3-presign.helper.js';
import {
  clearOrganisationLogo,
  clearUserProfileAvatar,
  replaceOrganisationLogo,
  replaceUserProfileAvatar,
} from '../form-submissions/file-attachments.helper.js';
import { buildVendorSearchWhere } from './vendor-search.js';
import type {
  CreateVendorDto,
  UpdateVendorDto,
} from './dto/vendor-request.dto.js';
import type {
  VendorDetailDto,
  VendorListItemDto,
  VendorMutationResponseDto,
} from './dto/vendor-response.dto.js';
import {
  paginated,
  parseListQuery,
  type ListQuery,
} from '../user-management/common/list-query.js';
import {
  appendOrganisationNda,
  getLatestOrganisationNda,
  parseOrganisationNdaUpload,
  type OrganisationNdaDto,
  type OrganisationNdaUploadInput,
} from './organisation-nda.js';
import {
  asNdaVerification,
  verifiedNdaDeactivatePatch,
  type NdaVerification,
} from './nda-verification.js';
import {
  getVendorNdaByOrganisationId,
  rejectVendorNda,
  uploadVendorNda,
  verifyVendorNda,
  type VendorNdaDto,
} from './vendor-nda.js';

export type VendorListQuery = ListQuery & {
  countryId?: string;
  stateId?: string;
  cityId?: string;
  organisationType?: string;
  industry?: string;
  /** ISO date (inclusive lower bound on createdAt). */
  createdAtFrom?: string;
  /** ISO date (inclusive upper bound on createdAt). */
  createdAtTo?: string;
  /**
   * `ui` (default): search name/code/email/contact.
   * `ai`: search name/code/legalName/tradeName only (no contact fields).
   */
  searchMode?: 'ui' | 'ai';
  /** When true, match whole name/code fields only (no substring / industry-type contains). */
  exactMatch?: boolean;
};

export type VendorStatisticsQuery = {
  groupBy?:
    | 'industry'
    | 'organisationType'
    | 'country'
    | 'state'
    | 'city'
    | 'zipCode';
  metric?: 'count';
  sortOrder?: 'asc' | 'desc';
  industry?: string;
  organisationType?: string;
  countryId?: string;
  stateId?: string;
  cityId?: string;
  createdAtFrom?: string;
  createdAtTo?: string;
  /** active | inactive | all (all = no isActive filter). Default active. */
  status?: string;
};

export type VendorCompletenessQuery = {
  field?: 'website' | 'linkedin' | 'logo' | 'geo' | 'industry' | 'organisationType';
  state?: 'missing' | 'present';
  page?: string;
  pageSize?: string;
  status?: string;
};

const orgInclude = {
  organisationCategory: {
    where: { isActive: true },
    select: { rfpCategory: { select: { id: true, name: true } } },
  },
  countries: { select: { id: true, name: true } },
  states: { select: { id: true, name: true } },
  cities: { select: { id: true, name: true } },
  fileAttachments: { select: { id: true, fileKey: true, isActive: true } },
  ndaFileAttachment: { select: { createdAt: true, isActive: true } },
} as const;

@Injectable()
export class VendorsService {
  constructor(
    private readonly db: PrismaService,
    private readonly vendorOnboardNotifications: VendorOnboardNotificationService,
    private readonly ndaNotifications: NdaNotificationService,
  ) {}

  private emptyToNull(v: string | null | undefined): string | null | undefined {
    if (v === undefined) return undefined;
    if (v === null) return null;
    const t = v.trim();
    return t.length ? t : null;
  }

  async categoryOptions(query: Pick<ListQuery, 'page' | 'pageSize' | 'search'>) {
    const { page, pageSize, search, skip } = parseListQuery(query);
    const where: Prisma.rfpCategoryOptionWhereInput = {
      isActive: true,
      ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      this.db.rfpCategoryOption.findMany({
        where,
        select: { id: true, name: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip,
        take: pageSize,
      }),
      this.db.rfpCategoryOption.count({ where }),
    ]);
    return paginated(items, total, page, pageSize);
  }

  private async validateCategoryIds(
    input: unknown,
  ): Promise<string[] | undefined> {
    if (input === undefined) return undefined;
    if (
      !Array.isArray(input) ||
      input.some(
        (id) =>
          typeof id !== 'string' ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id),
      )
    ) {
      throw new ApiError('VALIDATION_ERROR', 'Categories must be a list of IDs.');
    }
    const ids = [...new Set(input)];
    if (ids.length === 0) return ids;
    const found = await this.db.rfpCategoryOption.findMany({
      where: { id: { in: ids }, isActive: true },
      select: { id: true },
    });
    if (found.length !== ids.length) {
      throw new ApiError('VALIDATION_ERROR', 'Select active categories only.');
    }
    return ids;
  }

  private async syncCategories(
    tx: Prisma.TransactionClient,
    organisationId: string,
    categoryIds: string[],
    actorId: string,
  ) {
    await tx.organisationCategory.updateMany({
      where: {
        organisationId,
        isActive: true,
        ...(categoryIds.length ? { rfpCategoryId: { notIn: categoryIds } } : {}),
      },
      data: { isActive: false, updatedBy: actorId, updatedAt: new Date() },
    });
    for (const rfpCategoryId of categoryIds) {
      await tx.organisationCategory.upsert({
        where: {
          organisationId_rfpCategoryId: { organisationId, rfpCategoryId },
        },
        create: {
          organisationId,
          rfpCategoryId,
          createdBy: actorId,
          updatedBy: actorId,
        },
        update: { isActive: true, updatedBy: actorId, updatedAt: new Date() },
      });
    }
  }

  private async linkedOrgId(actorId: string): Promise<string | null> {
    const row = await this.db.organisations.findFirst({
      where: { linkedUserProfileId: actorId, isActive: true },
      select: { id: true },
    });
    return row?.id ?? null;
  }

  private assertNotLinkedVendor(ownId: string | null, action: string): void {
    if (ownId) {
      throw new ApiError('FORBIDDEN', `Vendor users cannot ${action}.`);
    }
  }

  private requireCreateFields(data: CreateVendorDto): {
    contactPersonName: string;
    email: string;
    addressLine1: string;
    zipCode: string;
    countryId: string;
    stateId: string;
    cityId: string;
  } {
    const contactPersonName =
      data.primaryContactName?.trim() || data.contactPersonName?.trim();
    if (!contactPersonName) {
      throw new ApiError('VALIDATION_ERROR', 'Contact person is required.');
    }
    const email = (data.primaryEmail ?? data.email)?.trim().toLowerCase();
    if (!email) {
      throw new ApiError('VALIDATION_ERROR', 'Email is required.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ApiError('VALIDATION_ERROR', 'Email format is invalid.');
    }
    const addressLine1 = data.addressLine1?.trim();
    if (!addressLine1) {
      throw new ApiError('VALIDATION_ERROR', 'Address line 1 is required.');
    }
    const zipCode = data.zipCode?.trim();
    if (!zipCode) {
      throw new ApiError('VALIDATION_ERROR', 'ZIP / postal code is required.');
    }
    const countryId = data.countryId?.trim();
    if (!countryId) {
      throw new ApiError('VALIDATION_ERROR', 'Country is required.');
    }
    const stateId = data.stateId?.trim();
    if (!stateId) {
      throw new ApiError('VALIDATION_ERROR', 'State is required.');
    }
    const cityId = data.cityId?.trim();
    if (!cityId) {
      throw new ApiError('VALIDATION_ERROR', 'City is required.');
    }
    return {
      contactPersonName,
      email,
      addressLine1,
      zipCode,
      countryId,
      stateId,
      cityId,
    };
  }

  private listSerialize(row: {
    id: string;
    organisationCode: string;
    organisationName: string;
    contactPersonName: string | null;
    email: string | null;
    phone: string | null;
    countryId: string | null;
    organisationType: string | null;
    organisationCategory: Array<{ rfpCategory: { id: string; name: string } }>;
    industry: string | null;
    isActive: boolean;
    verified: string | null;
    createdAt: Date;
    updatedAt: Date;
    countries: { name: string } | null;
  }): VendorListItemDto {
    return {
      id: row.id,
      organisationCode: row.organisationCode,
      organisationName: row.organisationName,
      contactPersonName: row.contactPersonName,
      primaryContactName: row.contactPersonName,
      email: row.email,
      primaryEmail: row.email,
      phone: row.phone,
      countryId: row.countryId,
      countryName: row.countries?.name ?? null,
      organisationType:
        row.organisationCategory
          .map((link) => link.rfpCategory.name)
          .join(', ') || null,
      industry: row.industry,
      status: row.isActive ? 'active' : 'inactive',
      verified: asNdaVerification(row.verified),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private async detailSerialize(row: {
    id: string;
    organisationCode: string;
    organisationName: string;
    legalName: string | null;
    tradeName: string | null;
    organisationType: string | null;
    industry: string | null;
    description: string | null;
    logoId: string | null;
    email: string | null;
    phone: string | null;
    contactPersonName: string | null;
    secondaryContactName: string | null;
    secondaryEmail: string | null;
    linkedUserProfileId: string | null;
    alternatePhone: string | null;
    fax: string | null;
    websiteUrl: string | null;
    linkedinUrl: string | null;
    addressLine1: string | null;
    addressLine2: string | null;
    landmark: string | null;
    zipCode: string | null;
    countryId: string | null;
    stateId: string | null;
    cityId: string | null;
    isActive: boolean;
    fileAttachmentId: string | null;
    verified: string | null;
    rejectComments: string | null;
    ndaFileAttachment: { createdAt: Date; isActive: boolean } | null;
    createdAt: Date;
    updatedAt: Date;
    countries: { name: string } | null;
    states: { name: string } | null;
    cities: { name: string } | null;
    fileAttachments: { fileKey: string; isActive: boolean } | null;
    organisationCategory: Array<{ rfpCategory: { id: string; name: string } }>;
  }, ownRecord = false): Promise<VendorDetailDto> {
    const fileKey =
      row.fileAttachments?.isActive !== false
        ? row.fileAttachments?.fileKey
        : null;
    const logoUrl = await tryPresignedDownloadUrl(fileKey);
    return {
      id: row.id,
      organisationCode: row.organisationCode,
      organisationName: row.organisationName,
      legalName: row.legalName,
      tradeName: row.tradeName,
      organisationType:
        row.organisationCategory
          .map((link) => link.rfpCategory.name)
          .join(', ') || null,
      categories: row.organisationCategory.map((link) => link.rfpCategory),
      industry: row.industry,
      description: row.description,
      logoId: row.logoId,
      logoUrl,
      fileAttachmentId: row.fileAttachmentId,
      ndaUploadedAt:
        row.fileAttachmentId && row.ndaFileAttachment?.isActive !== false
          ? row.ndaFileAttachment?.createdAt ?? null
          : null,
      verified: asNdaVerification(row.verified),
      rejectComments: row.rejectComments,
      email: row.email,
      primaryEmail: row.email,
      phone: row.phone,
      contactPersonName: row.contactPersonName,
      primaryContactName: row.contactPersonName,
      secondaryContactName: row.secondaryContactName,
      secondaryEmail: row.secondaryEmail,
      ownRecord,
      alternatePhone: row.alternatePhone,
      fax: row.fax,
      websiteUrl: row.websiteUrl,
      linkedinUrl: row.linkedinUrl,
      addressLine1: row.addressLine1,
      addressLine2: row.addressLine2,
      landmark: row.landmark,
      zipCode: row.zipCode,
      countryId: row.countryId,
      countryName: row.countries?.name ?? null,
      stateId: row.stateId,
      stateName: row.states?.name ?? null,
      cityId: row.cityId,
      cityName: row.cities?.name ?? null,
      status: row.isActive ? 'active' : 'inactive',
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private buildWhere(
    query: Pick<
      VendorListQuery,
      | 'status'
      | 'countryId'
      | 'stateId'
      | 'cityId'
      | 'organisationType'
      | 'industry'
      | 'createdAtFrom'
      | 'createdAtTo'
      | 'search'
      | 'searchMode'
      | 'exactMatch'
    >,
  ): Prisma.organisationsWhereInput {
    const search = query.search?.trim() ?? '';
    const isActive =
      query.status === 'active'
        ? true
        : query.status === 'inactive'
          ? false
          : undefined;

    const createdAt: Prisma.DateTimeFilter | undefined = (() => {
      const from = query.createdAtFrom?.trim();
      const to = query.createdAtTo?.trim();
      if (!from && !to) return undefined;
      const filter: Prisma.DateTimeFilter = {};
      if (from) {
        const d = new Date(from);
        if (!Number.isNaN(d.getTime())) filter.gte = d;
      }
      if (to) {
        const d = new Date(to);
        if (!Number.isNaN(d.getTime())) filter.lte = d;
      }
      return Object.keys(filter).length ? filter : undefined;
    })();

    const aiSearch = query.searchMode === 'ai';

    return {
      ...(isActive !== undefined ? { isActive } : {}),
      ...(query.countryId?.trim() ? { countryId: query.countryId.trim() } : {}),
      ...(query.stateId?.trim() ? { stateId: query.stateId.trim() } : {}),
      ...(query.cityId?.trim() ? { cityId: query.cityId.trim() } : {}),
      ...(query.organisationType?.trim()
        ? {
            organisationCategory: {
              some: {
                isActive: true,
                rfpCategory: {
                  OR: [
                    {
                      name: {
                        contains: query.organisationType.trim(),
                        mode: 'insensitive',
                      },
                    },
                    {
                      code: {
                        equals: query.organisationType.trim(),
                        mode: 'insensitive',
                      },
                    },
                  ],
                },
              },
            },
          }
        : {}),
      ...(query.industry?.trim()
        ? {
            industry: {
              contains: query.industry.trim(),
              mode: 'insensitive',
            },
          }
        : {}),
      ...(createdAt ? { createdAt } : {}),
      ...(buildVendorSearchWhere(search, aiSearch, query.exactMatch) ?? {}),
    };
  }

  async findAll(query: VendorListQuery, actorId?: string) {
    const { page, pageSize, search, sortBy, sortOrder, skip } =
      parseListQuery(query);
    const order = sortOrder as Prisma.SortOrder;
    const ownId = actorId ? await this.linkedOrgId(actorId) : null;
    const where: Prisma.organisationsWhereInput = {
      ...this.buildWhere({ ...query, search }),
      ...(ownId ? { id: ownId } : {}),
    };

    const orderBy: Prisma.organisationsOrderByWithRelationInput =
      sortBy === 'organisationName' || sortBy === 'name'
        ? { organisationName: order }
        : sortBy === 'organisationCode' || sortBy === 'code'
          ? { organisationCode: order }
          : sortBy === 'industry'
            ? { industry: order }
            : sortBy === 'status'
              ? { isActive: order }
              : sortBy === 'updatedAt'
                ? { updatedAt: order }
                : { createdAt: order };

    const [items, total] = await Promise.all([
      this.db.organisations.findMany({
        where,
        orderBy,
        skip,
        take: pageSize,
        include: {
          countries: { select: { name: true } },
          organisationCategory: orgInclude.organisationCategory,
        },
      }),
      this.db.organisations.count({ where }),
    ]);

    return {
      ...paginated(
        items.map((item) => this.listSerialize(item)),
        total,
        page,
        pageSize,
      ),
      ownVendorOnly: Boolean(ownId),
    };
  }

  async getStatistics(query: VendorStatisticsQuery) {
    // Default active (vendor page KPIs). status=all → unfiltered (matches list API total).
    const statusFilter =
      query.status === 'all'
        ? undefined
        : (query.status ?? 'active');
    const where = this.buildWhere({
      ...(statusFilter != null ? { status: statusFilter } : {}),
      countryId: query.countryId,
      stateId: query.stateId,
      cityId: query.cityId,
      organisationType: query.organisationType,
      industry: query.industry,
      createdAtFrom: query.createdAtFrom,
      createdAtTo: query.createdAtTo,
    });

    const total = await this.db.organisations.count({ where });
    const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';
    const groupBy = query.groupBy;

    if (!groupBy) {
      return { total, metric: 'count' as const };
    }

    if (groupBy === 'organisationType') {
      const groups = await this.db.organisationCategory.groupBy({
        by: ['rfpCategoryId'],
        where: {
          isActive: true,
          rfpCategory: { isActive: true },
          organisations: { is: where },
        },
        _count: { _all: true },
      });
      const categories = await this.db.rfpCategoryOption.findMany({
        where: { id: { in: groups.map((group) => group.rfpCategoryId) } },
        select: { id: true, name: true },
      });
      const names = new Map(
        categories.map((category) => [category.id, category.name]),
      );
      const missingCount = await this.db.organisations.count({
        where: {
          AND: [where, { organisationCategory: { none: { isActive: true } } }],
        },
      });
      const buckets: Array<{
        id: string | null;
        type: string | null;
        count: number;
      }> = groups.map((group) => ({
          id: group.rfpCategoryId,
          type: names.get(group.rfpCategoryId) ?? null,
          count: group._count._all,
        }));
      if (missingCount) buckets.push({ id: null, type: null, count: missingCount });
      buckets.sort((a, b) =>
        sortOrder === 'asc' ? a.count - b.count : b.count - a.count,
      );
      await this.attachGroupSamples(buckets, groupBy, where);
      return { total, metric: 'count' as const, groupBy, buckets };
    }

    if (
      groupBy === 'industry' ||
      groupBy === 'zipCode'
    ) {
      const rows = await this.db.organisations.groupBy({
        by: [groupBy],
        where,
        _count: { _all: true },
      });
      const sorted = [...rows].sort((a, b) =>
        sortOrder === 'asc'
          ? a._count._all - b._count._all
          : b._count._all - a._count._all,
      );
      const key =
        groupBy === 'industry'
          ? 'industry'
          : 'zipCode';
      const buckets = sorted.map((r) => ({
        [key]: (r[groupBy] as string | null) ?? null,
        count: r._count._all,
      }));
      await this.attachGroupSamples(buckets, groupBy, where);
      return {
        total,
        metric: 'count' as const,
        groupBy,
        buckets,
      };
    }

    const fk =
      groupBy === 'country'
        ? 'countryId'
        : groupBy === 'state'
          ? 'stateId'
          : 'cityId';

    const rows = await this.db.organisations.groupBy({
      by: [fk],
      where,
      _count: { _all: true },
    });
    const sorted = [...rows].sort((a, b) =>
      sortOrder === 'asc'
        ? a._count._all - b._count._all
        : b._count._all - a._count._all,
    );

    const ids = sorted
      .map((r) => r[fk] as string | null)
      .filter((id): id is string => Boolean(id));

    let nameRows: Array<{ id: string; name: string }> = [];
    if (ids.length) {
      if (groupBy === 'country') {
        nameRows = await this.db.countries.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        });
      } else if (groupBy === 'state') {
        nameRows = await this.db.states.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        });
      } else {
        nameRows = await this.db.cities.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        });
      }
    }
    const names = new Map(nameRows.map((r) => [r.id, r.name] as const));

    const buckets = sorted.map((r) => {
      const id = r[fk] as string | null;
      return {
        id,
        name: id ? (names.get(id) ?? null) : null,
        count: r._count._all,
      };
    });

    await this.attachGroupSamples(buckets, groupBy, where);

    return { total, metric: 'count' as const, groupBy, buckets };
  }

  /** Up to `cap` name+description rows for Ask AI one-liners. */
  async sampleSummaries(
    cap = 5,
    status?: 'active' | 'inactive',
  ): Promise<Array<{ displayName: string; description?: string }>> {
    const where = this.buildWhere(status ? { status } : {});
    const rows = await this.db.organisations.findMany({
      where,
      take: cap,
      orderBy: { organisationName: 'asc' },
      select: {
        organisationName: true,
        legalName: true,
        description: true,
      },
    });
    return rows.map((row) => this.toVendorSample(row));
  }

  private toVendorSample(row: {
    organisationName: string;
    legalName: string | null;
    description: string | null;
  }): { displayName: string; description?: string } {
    const displayName =
      row.legalName?.trim() || row.organisationName?.trim() || '';
    let description = row.description?.trim() || undefined;
    if (description) {
      if (/^AI Insights demo vendor\s*[—–-]\s*.+$/i.test(description)) {
        description = 'AI Insights demo vendor';
      }
      description = description.replace(/[.]+$/, '').trim() || undefined;
    }
    return {
      displayName,
      ...(description ? { description } : {}),
    };
  }

  /**
   * Up to 5 name+description samples per groupBy bucket for Ask AI one-liners.
   * ponytail: N queries per bucket — fine while bucket count stays small.
   */
  private async attachGroupSamples(
    buckets: Array<Record<string, unknown>>,
    groupBy:
      | 'industry'
      | 'organisationType'
      | 'country'
      | 'state'
      | 'city'
      | 'zipCode',
    baseWhere: Prisma.organisationsWhereInput,
    cap = 5,
  ) {
    for (const bucket of buckets) {
      const extra: Prisma.organisationsWhereInput = {};
      if (groupBy === 'industry') {
        const v = bucket.industry;
        if (v == null) extra.industry = null;
        else if (v === '') extra.industry = '';
        else extra.industry = String(v);
      } else if (groupBy === 'organisationType') {
        extra.organisationCategory = {
          ...(bucket.id == null
            ? { none: { isActive: true } }
            : { some: { isActive: true, rfpCategoryId: String(bucket.id) } }),
        };
      } else if (groupBy === 'zipCode') {
        const v = bucket.zipCode;
        if (v == null) extra.zipCode = null;
        else if (v === '') extra.zipCode = '';
        else extra.zipCode = String(v);
      } else if (groupBy === 'country') {
        extra.countryId = bucket.id == null ? null : String(bucket.id);
      } else if (groupBy === 'state') {
        extra.stateId = bucket.id == null ? null : String(bucket.id);
      } else {
        extra.cityId = bucket.id == null ? null : String(bucket.id);
      }

      const rows = await this.db.organisations.findMany({
        where: { AND: [baseWhere, extra] },
        take: cap,
        orderBy: { organisationName: 'asc' },
        select: {
          id: true,
          organisationName: true,
          legalName: true,
          description: true,
        },
      });

      const ids = rows.map((r) => r.id);
      const contractRows =
        ids.length === 0
          ? []
          : await this.db.contractDetails.groupBy({
              by: ['vendorId'],
              where: {
                vendorId: { in: ids },
                isActive: true,
                parentContractId: null,
                status: 'active',
              },
              _count: { _all: true },
              _sum: { budgetValue: true },
            });
      const byVendor = new Map(
        contractRows.map((r) => [
          r.vendorId,
          {
            contractCount: r._count._all,
            combinedValue: Number(r._sum.budgetValue ?? 0),
          },
        ]),
      );

      bucket.samples = rows.map((row) => {
        const sample = this.toVendorSample(row);
        const stats = byVendor.get(row.id);
        return {
          ...sample,
          contractCount: stats?.contractCount ?? 0,
          combinedValue: stats?.combinedValue ?? 0,
        };
      });
    }
  }

  async getCompleteness(query: VendorCompletenessQuery) {
    const where = this.buildWhere({ status: query.status ?? 'active' });
    const total = await this.db.organisations.count({ where });

    const field = query.field;
    if (!field) {
      const [
        websiteMissing,
        linkedinMissing,
        logoMissing,
        geoMissing,
        industryMissing,
        typeMissing,
      ] = await Promise.all([
        this.db.organisations.count({
          where: { ...where, OR: [{ websiteUrl: null }, { websiteUrl: '' }] },
        }),
        this.db.organisations.count({
          where: {
            ...where,
            OR: [{ linkedinUrl: null }, { linkedinUrl: '' }],
          },
        }),
        this.db.organisations.count({
          where: { ...where, logoId: null },
        }),
        this.db.organisations.count({
          where: { ...where, countryId: null },
        }),
        this.db.organisations.count({
          where: {
            ...where,
            OR: [{ industry: null }, { industry: '' }],
          },
        }),
        this.db.organisations.count({
          where: {
            ...where,
            organisationCategory: { none: { isActive: true } },
          },
        }),
      ]);

      const pct = (present: number) =>
        total === 0 ? 0 : Math.round((present / total) * 10000) / 100;

      return {
        total,
        website: {
          present: total - websiteMissing,
          missing: websiteMissing,
          percentage: pct(total - websiteMissing),
        },
        linkedin: {
          present: total - linkedinMissing,
          missing: linkedinMissing,
          percentage: pct(total - linkedinMissing),
        },
        logo: {
          present: total - logoMissing,
          missing: logoMissing,
          percentage: pct(total - logoMissing),
        },
        geo: {
          complete: total - geoMissing,
          missing: geoMissing,
          percentage: pct(total - geoMissing),
        },
        industry: {
          present: total - industryMissing,
          missing: industryMissing,
          percentage: pct(total - industryMissing),
        },
        organisationType: {
          present: total - typeMissing,
          missing: typeMissing,
          percentage: pct(total - typeMissing),
        },
      };
    }

    const missing = query.state !== 'present';
    const fieldWhere: Prisma.organisationsWhereInput =
      field === 'website'
        ? missing
          ? { OR: [{ websiteUrl: null }, { websiteUrl: '' }] }
          : { NOT: { OR: [{ websiteUrl: null }, { websiteUrl: '' }] } }
        : field === 'linkedin'
          ? missing
            ? { OR: [{ linkedinUrl: null }, { linkedinUrl: '' }] }
            : { NOT: { OR: [{ linkedinUrl: null }, { linkedinUrl: '' }] } }
          : field === 'logo'
            ? missing
              ? { logoId: null }
              : { logoId: { not: null } }
            : field === 'industry'
              ? missing
                ? { OR: [{ industry: null }, { industry: '' }] }
                : { NOT: { OR: [{ industry: null }, { industry: '' }] } }
              : field === 'organisationType'
                ? missing
                  ? { organisationCategory: { none: { isActive: true } } }
                  : { organisationCategory: { some: { isActive: true } } }
                : missing
                  ? { countryId: null }
                  : { countryId: { not: null } };

    const { page, pageSize, skip } = parseListQuery(query);
    const listWhere: Prisma.organisationsWhereInput = {
      AND: [where, fieldWhere],
    };

    const [items, matchTotal] = await Promise.all([
      this.db.organisations.findMany({
        where: listWhere,
        orderBy: { organisationName: 'asc' },
        skip,
        take: pageSize,
        select: {
          id: true,
          organisationCode: true,
          organisationName: true,
          industry: true,
          organisationType: true,
          organisationCategory: {
            where: { isActive: true },
            select: { rfpCategory: { select: { name: true } } },
          },
          websiteUrl: true,
          linkedinUrl: true,
          logoId: true,
          countryId: true,
        },
      }),
      this.db.organisations.count({ where: listWhere }),
    ]);

    return paginated(
      items.map((r) => ({
        id: r.id,
        organisationCode: r.organisationCode,
        organisationName: r.organisationName,
        industry: r.industry,
        organisationType:
          r.organisationCategory
            .map((link) => link.rfpCategory.name)
            .join(', ') || null,
        websiteUrl: r.websiteUrl,
        linkedinUrl: r.linkedinUrl,
        hasLogo: Boolean(r.logoId),
        hasCountry: Boolean(r.countryId),
      })),
      matchTotal,
      page,
      pageSize,
    );
  }

  async findOne(id: string, actorId?: string): Promise<VendorDetailDto> {
    const ownId = actorId ? await this.linkedOrgId(actorId) : null;
    if (ownId && ownId !== id) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Vendor not found.');
    }
    const row = await this.db.organisations.findUnique({
      where: { id },
      include: orgInclude,
    });
    if (!row) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Vendor not found.');
    }
    return this.detailSerialize(row, ownId === id);
  }

  /** Resolve country UUID by name for AI filters (e.g. "India"). */
  async findCountryIdByName(name: string): Promise<string | undefined> {
    const trimmed = name.trim();
    if (!trimmed) return undefined;
    const row = await this.db.countries.findFirst({
      where: { name: { equals: trimmed, mode: 'insensitive' } },
      select: { id: true },
    });
    if (row) return row.id;
    const fuzzy = await this.db.countries.findFirst({
      where: { name: { contains: trimmed, mode: 'insensitive' } },
      select: { id: true },
    });
    return fuzzy?.id;
  }

  async create(
    data: CreateVendorDto,
    actorId: string,
  ): Promise<VendorMutationResponseDto> {
    this.assertNotLinkedVendor(await this.linkedOrgId(actorId), 'create vendors');
    const name = data.organisationName?.trim();
    if (!name) {
      throw new ApiError('VALIDATION_ERROR', 'Organisation name is required.');
    }

    const required = this.requireCreateFields(data);
    const categoryIds = (await this.validateCategoryIds(data.categoryIds)) ?? [];

    const organisationCode = parseOrganisationCode(data.organisationCode);

    const [existingAuth, existingProfile] = await Promise.all([
      this.db.authUser.findUnique({ where: { email: required.email } }),
      this.db.userProfile.findUnique({ where: { email: required.email } }),
    ]);
    if (existingAuth || existingProfile) {
      throw new ApiError(
        'EMAIL_ALREADY_EXISTS',
        'Email is already in use. Please use a different email.',
      );
    }

    const vendorRole = await this.db.role.findFirst({
      where: { code: ROLE_CODES.VENDOR, isActive: true },
      select: { id: true },
    });
    if (!vendorRole) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Vendor role is not configured.',
      );
    }

    // ponytail: vendor mapping requires a department — use first active dept
    const department = await this.db.department.findFirst({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true },
    });
    if (!department) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'No active department available for vendor user mapping.',
      );
    }

    const passwordHash = await hashPassword(VENDOR_DEFAULT_PASSWORD);
    const authId = newId('usr');
    let createdOrgId: string | null = null;
    let createdProfileId: string | null = null;

    try {
      await this.db.$transaction(async (tx) => {
        const org = await tx.organisations.create({
          data: {
            organisationName: name,
            organisationCode,
            legalName: this.emptyToNull(data.legalName) ?? null,
            tradeName: this.emptyToNull(data.tradeName) ?? null,
            organisationType: null,
            industry: this.emptyToNull(data.industry) ?? null,
            description: this.emptyToNull(data.description) ?? null,
            email: required.email,
            phone: this.emptyToNull(data.phone) ?? null,
            contactPersonName: required.contactPersonName,
            secondaryContactName: this.emptyToNull(data.secondaryContactName) ?? null,
            secondaryEmail: this.emptyToNull(data.secondaryEmail)?.toLowerCase() ?? null,
            alternatePhone: this.emptyToNull(data.alternatePhone) ?? null,
            fax: this.emptyToNull(data.fax) ?? null,
            websiteUrl: this.emptyToNull(data.websiteUrl) ?? null,
            linkedinUrl: this.emptyToNull(data.linkedinUrl) ?? null,
            addressLine1: required.addressLine1,
            addressLine2: this.emptyToNull(data.addressLine2) ?? null,
            landmark: this.emptyToNull(data.landmark) ?? null,
            zipCode: required.zipCode,
            countryId: required.countryId,
            stateId: required.stateId,
            cityId: required.cityId,
            isActive: data.status !== 'inactive',
            createdBy: actorId,
            updatedBy: actorId,
          },
        });
        createdOrgId = org.id;
        await this.syncCategories(tx, org.id, categoryIds, actorId);

        const profile = await tx.userProfile.create({
          data: {
            firstName: required.contactPersonName,
            lastName: '', // ponytail: profile schema requires lastName; vendor contact is one field
            email: required.email,
            phone: this.emptyToNull(data.phone) ?? null,
            userAccountType: 'external',
            mustChangePassword: true,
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
            name: required.contactPersonName,
            email: required.email,
            emailVerified: false,
            updatedAt: new Date(),
          },
        });

        await tx.authAccount.create({
          data: {
            id: newId('acct'),
            accountId: required.email,
            providerId: 'credential',
            userId: authId,
            password: passwordHash,
            updatedAt: new Date(),
          },
        });

        await tx.userMapping.create({
          data: {
            userId: profile.id,
            departmentId: department.id,
            roleId: vendorRole.id,
            isActive: true,
            createdBy: actorId,
            updatedBy: actorId,
            updatedAt: new Date(),
          },
        });

        await tx.organisations.update({
          where: { id: org.id },
          data: { linkedUserProfileId: profile.id },
        });

        if (data.logo) {
          if (!data.logo.fileKey?.trim()) {
            throw new ApiError('VALIDATION_ERROR', 'Logo fileKey is required.');
          }
          await replaceOrganisationLogo(tx, org.id, data.logo, actorId);
          await replaceUserProfileAvatar(tx, profile.id, data.logo, actorId);
        }
      });
    } catch (e) {
      if (e instanceof ApiError) throw e;
      throw new ApiError('VALIDATION_ERROR', 'Failed to create vendor.');
    }

    if (createdOrgId && createdProfileId) {
      await this.vendorOnboardNotifications.notifyVendorOnboard({
        organisationId: createdOrgId,
        profileId: createdProfileId,
        contactPersonName: required.contactPersonName,
        email: required.email,
        organisationName: name,
        password: VENDOR_DEFAULT_PASSWORD,
      });
    }

    return {
      success: true,
      message: 'Vendor created successfully.',
      id: createdOrgId!,
    };
  }

  async update(
    id: string,
    data: UpdateVendorDto,
    actorId: string,
  ): Promise<VendorMutationResponseDto> {
    const existing = await this.db.organisations.findUnique({
      where: { id },
      select: {
        id: true,
        organisationCode: true,
        email: true,
        contactPersonName: true,
        linkedUserProfileId: true,
      },
    });
    if (!existing) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Vendor not found.');
    }
    const categoryIds = await this.validateCategoryIds(data.categoryIds);

    const ownId = await this.linkedOrgId(actorId);
    if (ownId && ownId !== id) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Vendor not found.');
    }

    if (data.email !== undefined || data.primaryEmail !== undefined) {
      const nextEmail =
        this.emptyToNull(data.primaryEmail ?? data.email)?.toLowerCase() ?? null;
      const currentEmail = existing.email?.trim().toLowerCase() ?? null;
      if (nextEmail !== currentEmail) {
        throw new ApiError(
          'VALIDATION_ERROR',
          'Vendor email cannot be changed after creation.',
        );
      }
    }

    const patch: Prisma.organisationsUncheckedUpdateInput = {
      updatedBy: actorId,
      updatedAt: new Date(),
      organisationType: null,
    };

    if (ownId) {
      delete patch.organisationName;
      delete patch.organisationCode;
      delete patch.isActive;
    } else {
      if (data.organisationName !== undefined) {
        const name = data.organisationName.trim();
        if (!name) {
          throw new ApiError(
            'VALIDATION_ERROR',
            'Organisation name is required.',
          );
        }
        patch.organisationName = name;
      }

      if (data.organisationCode !== undefined) {
        patch.organisationCode = parseOrganisationCode(data.organisationCode);
      }
    }

    const nullableKeys = [
      ...(ownId
        ? ([
            'legalName',
            'tradeName',
            'industry',
            'description',
            'phone',
            'contactPersonName',
            'secondaryContactName',
            'secondaryEmail',
            'alternatePhone',
            'fax',
            'websiteUrl',
            'linkedinUrl',
            'addressLine1',
            'addressLine2',
            'landmark',
            'zipCode',
          ] as const)
        : ([
            'legalName',
            'tradeName',
            'industry',
            'description',
            'phone',
            'contactPersonName',
            'secondaryContactName',
            'secondaryEmail',
            'alternatePhone',
            'fax',
            'websiteUrl',
            'linkedinUrl',
            'addressLine1',
            'addressLine2',
            'landmark',
            'zipCode',
          ] as const)),
    ];

    for (const key of nullableKeys) {
      if (data[key] !== undefined) {
        (patch as Record<string, unknown>)[key] = this.emptyToNull(data[key]);
      }
    }

    if (data.primaryContactName !== undefined) {
      patch.contactPersonName = this.emptyToNull(data.primaryContactName);
    }

    const nextContact =
      patch.contactPersonName !== undefined
        ? patch.contactPersonName
        : existing.contactPersonName;
    if (!String(nextContact ?? '').trim()) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Primary contact is required.',
      );
    }

    if (data.countryId !== undefined) {
      patch.countryId = this.emptyToNull(data.countryId) ?? null;
    }
    if (data.stateId !== undefined) {
      patch.stateId = this.emptyToNull(data.stateId) ?? null;
    }
    if (data.cityId !== undefined) {
      patch.cityId = this.emptyToNull(data.cityId) ?? null;
    }

    if (data.status !== undefined && !ownId) {
      patch.isActive = data.status !== 'inactive';
    }

    try {
      await this.db.$transaction(async (tx) => {
        await tx.organisations.update({ where: { id }, data: patch });
        if (categoryIds !== undefined) {
          await this.syncCategories(tx, id, categoryIds, actorId);
        }

        if (data.logo === null) {
          await clearOrganisationLogo(tx, id, actorId);
          if (existing.linkedUserProfileId) {
            await clearUserProfileAvatar(
              tx,
              existing.linkedUserProfileId,
              actorId,
            );
          }
        } else if (data.logo !== undefined) {
          if (!data.logo.fileKey?.trim()) {
            throw new ApiError('VALIDATION_ERROR', 'Logo fileKey is required.');
          }
          await replaceOrganisationLogo(tx, id, data.logo, actorId);
          if (existing.linkedUserProfileId) {
            await replaceUserProfileAvatar(
              tx,
              existing.linkedUserProfileId,
              data.logo,
              actorId,
            );
          }
        }
      });
    } catch (e) {
      if (e instanceof ApiError) throw e;
      throw new ApiError(
        'CODE_ALREADY_EXISTS',
        'Vendor already exists.',
      );
    }

    return { success: true, message: 'Vendor updated successfully.', id };
  }

  async delete(
    id: string,
    actorId: string,
  ): Promise<VendorMutationResponseDto> {
    this.assertNotLinkedVendor(await this.linkedOrgId(actorId), 'deactivate vendors');
    const existing = await this.db.organisations.findFirst({
      where: { id, isActive: true },
      select: { id: true, verified: true, fileAttachmentId: true },
    });
    if (!existing) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Active vendor not found.');
    }

    const ndaReset = verifiedNdaDeactivatePatch(existing);
    await this.db.$transaction(async (tx) => {
      if (ndaReset.reset && ndaReset.signedFileId) {
        await tx.fileAttachments.updateMany({
          where: { id: ndaReset.signedFileId },
          data: { isActive: false, updatedBy: actorId, updatedAt: new Date() },
        });
      }
      await tx.organisations.update({
        where: { id },
        data: {
          isActive: false,
          ...(ndaReset.reset
            ? { verified: null, rejectComments: null, fileAttachmentId: null }
            : {}),
          updatedBy: actorId,
          updatedAt: new Date(),
        },
      });
    });

    return { success: true, message: 'Vendor deactivated successfully.', id };
  }

  async reactivate(
    id: string,
    actorId: string,
  ): Promise<VendorMutationResponseDto> {
    this.assertNotLinkedVendor(await this.linkedOrgId(actorId), 'reactivate vendors');
    const existing = await this.db.organisations.findFirst({
      where: { id, isActive: false },
      select: { id: true },
    });
    if (!existing) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Inactive vendor not found.');
    }

    await this.db.organisations.update({
      where: { id },
      data: {
        isActive: true,
        updatedBy: actorId,
        updatedAt: new Date(),
      },
    });

    return { success: true, message: 'Vendor reactivated successfully.', id };
  }

  /** Latest NDA only — full history remains in organisationNda / fileAttachments. */
  getOrganisationNda(): Promise<OrganisationNdaDto | null> {
    return getLatestOrganisationNda(this.db);
  }

  async uploadOrganisationNda(
    actorId: string,
    body: OrganisationNdaUploadInput,
  ): Promise<OrganisationNdaDto> {
    this.assertNotLinkedVendor(
      await this.linkedOrgId(actorId),
      'upload organisation NDA',
    );
    const input = parseOrganisationNdaUpload(body);
    const hadPriorNda = (await this.db.organisationNda.count()) > 0;
    const saved = await this.db.$transaction(async (tx) => {
      const nda = await appendOrganisationNda(tx, actorId, input);
      if (hadPriorNda) {
        await tx.fileAttachments.updateMany({
          where: { organisations_nda: { some: {} } },
          data: { isActive: false, updatedBy: actorId, updatedAt: new Date() },
        });
        await tx.organisations.updateMany({
          where: {
            OR: [
              { fileAttachmentId: { not: null } },
              { verified: { not: null } },
              { rejectComments: { not: null } },
            ],
          },
          data: {
            verified: null,
            rejectComments: null,
            fileAttachmentId: null,
            updatedBy: actorId,
            updatedAt: new Date(),
          },
        });
      }
      return nda;
    });
    await this.ndaNotifications.notifyOrganisationNdaUploaded({
      hadPriorNda,
      ndaId: saved.id,
      fileName: saved.originalFileName,
      uploadedAt: new Date(saved.createdAt),
    });
    return saved;
  }

  /** Vendor signed NDA → organisations.fileAttachmentId (review status cleared). */
  async uploadVendorNda(
    actorId: string,
    body: OrganisationNdaUploadInput,
  ): Promise<VendorNdaDto> {
    const organisationId = await this.linkedOrgId(actorId);
    if (!organisationId) {
      throw new ApiError('FORBIDDEN', 'Only vendor users can upload a vendor NDA.');
    }
    const existing = await this.db.organisations.findFirst({
      where: { id: organisationId, isActive: true },
      select: { fileAttachmentId: true, organisationName: true },
    });
    const saved = await this.db.$transaction((tx) =>
      uploadVendorNda(tx, organisationId, actorId, body),
    );
    if (
      existing &&
      shouldNotifyVendorNdaUpload(Boolean(existing.fileAttachmentId))
    ) {
      await this.ndaNotifications.notifyVendorNdaUploaded({
        organisationId,
        vendorName: existing.organisationName,
        fileAttachmentId: saved.fileAttachmentId,
        fileName: saved.originalFileName,
        uploadedAt: new Date(),
      });
    }
    return saved;
  }

  getVendorNda(organisationId: string): Promise<VendorNdaDto | null> {
    return getVendorNdaByOrganisationId(this.db, organisationId);
  }

  async verifyVendorOrganisationNda(
    organisationId: string,
    actorId: string,
  ): Promise<{ id: string; verified: NdaVerification }> {
    this.assertNotLinkedVendor(
      await this.linkedOrgId(actorId),
      'verify vendor NDA',
    );
    return verifyVendorNda(this.db, organisationId, actorId);
  }

  async rejectVendorOrganisationNda(
    organisationId: string,
    actorId: string,
    comment: string,
  ): Promise<{ id: string; verified: NdaVerification }> {
    this.assertNotLinkedVendor(
      await this.linkedOrgId(actorId),
      'reject vendor NDA',
    );
    const saved = await rejectVendorNda(
      this.db,
      organisationId,
      actorId,
      comment,
    );
    await this.ndaNotifications.notifyVendorNdaRejected({
      organisationId,
      reason: comment,
    });
    return saved;
  }
}
