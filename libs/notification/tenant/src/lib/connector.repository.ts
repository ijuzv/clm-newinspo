import { Prisma } from '@clm/client-database';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { pickDefaultOrSoleActive } from './pick-default-or-sole-active.js';

/** Config keys that stay empty on edit keep the previously stored value. */
const SECRET_KEYS = new Set([
  'webhookUrl',
  'url',
  'smtpPassword',
  'apiKey',
  'clientSecret',
  'password',
  'authHeader',
  'webhookSecret',
  'webhookHmacKey',
  'rsaPrivateKey',
]);

const ESIGN_CATEGORY = 'esign';
/** createdById of the seeded hosted e-sign rows (one per vendor); never changed by updates. */
export const HOSTED_ESIGN_MARKER = 'esign-hosted';

const HOSTED_ESIGN_NAMES: Record<string, string> = {
  docusign: 'DocuSign',
  docuseal: 'DocuSeal',
};

const typeInclude = {
  connectorType: { select: { id: true, code: true, category: true } },
} as const;

export type ConnectorRow = {
  id: string;
  name: string;
  category: string;
  connectorTypeId: string;
  /** Type code (e.g. slack, docuseal) for API / adapters. */
  connectorType: string;
  description: string | null;
  config: Record<string, unknown>;
  isDefault: boolean;
  isActive: boolean;
  useHostedCredentials: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdById: string | null;
  updatedById: string | null;
};

type DbConnector = {
  id: string;
  name: string;
  category: string;
  connectorTypeId: string;
  description: string | null;
  config: unknown;
  isDefault: boolean;
  isActive: boolean;
  useHostedCredentials: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdById: string | null;
  updatedById: string | null;
  connectorType: { id: string; code: string; category: string };
};

function asConfig(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

/** Strip secrets for API responses; set *Set flags when present. */
function redactConfigForClient(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...config };
  for (const key of SECRET_KEYS) {
    if (out[key] != null && String(out[key]).trim()) {
      delete out[key];
      out[`${key}Set`] = true;
    }
  }
  return out;
}

@Injectable()
export class ConnectorRepository {
  constructor(private readonly db: PrismaService) {}

  async resolveTypeIdByCode(code: string): Promise<string | null> {
    const row = await this.db.connectorType.findFirst({
      where: { code },
      select: { id: true },
    });
    return row?.id ?? null;
  }

  async findTypeByCode(code: string) {
    return this.db.connectorType.findFirst({ where: { code } });
  }

  async listActiveTypes() {
    return this.db.connectorType.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async findDefaultActiveByType(
    connectorTypeCode: string,
  ): Promise<ConnectorRow | null> {
    const preferred = await this.db.connector.findFirst({
      where: {
        connectorType: { code: connectorTypeCode },
        isDefault: true,
        isActive: true,
      },
      include: typeInclude,
    });
    if (preferred) return this.toRow(preferred);
    const any = await this.db.connector.findFirst({
      where: {
        connectorType: { code: connectorTypeCode },
        isActive: true,
      },
      orderBy: { updatedAt: 'desc' },
      include: typeInclude,
    });
    return any ? this.toRow(any) : null;
  }

  async findDefaultActiveByCategory(
    category: string,
  ): Promise<ConnectorRow | null> {
    if (category === ESIGN_CATEGORY) {
      const active = await this.db.connector.findFirst({
        where: { category: ESIGN_CATEGORY, isActive: true },
        include: typeInclude,
      });
      return active ? this.toRow(active) : null;
    }
    const actives = await this.db.connector.findMany({
      where: { category, isActive: true },
      include: typeInclude,
    });
    const picked = pickDefaultOrSoleActive(actives);
    return picked ? this.toRow(picked) : null;
  }

  async countActiveByCategory(category: string): Promise<number> {
    return this.db.connector.count({
      where: { category, isActive: true },
    });
  }

  async findById(id: string): Promise<ConnectorRow | null> {
    const row = await this.db.connector.findUnique({
      where: { id },
      include: typeInclude,
    });
    return row ? this.toRow(row) : null;
  }

  /** Seeded hosted e-sign row for a vendor, active or not. */
  async findHosted(provider: string): Promise<ConnectorRow | null> {
    const row = await this.db.connector.findFirst({
      where: {
        category: ESIGN_CATEGORY,
        connectorType: { code: provider },
        createdById: HOSTED_ESIGN_MARKER,
      },
      include: typeInclude,
    });
    return row ? this.toRow(row) : null;
  }

  /** Create the seeded row (inactive), or merge only the given keys into it. */
  async upsertHosted(
    provider: string,
    keys: Record<string, unknown>,
  ): Promise<ConnectorRow> {
    const existing = await this.findHosted(provider);
    if (existing) {
      const row = await this.db.connector.update({
        where: { id: existing.id },
        data: {
          config: { ...existing.config, ...keys } as Prisma.InputJsonValue,
        },
        include: typeInclude,
      });
      return this.toRow(row);
    }
    const typeId = await this.resolveTypeIdByCode(provider);
    if (!typeId) {
      throw new Error(`Unknown connector type: ${provider}`);
    }
    const row = await this.db.connector.create({
      data: {
        name: HOSTED_ESIGN_NAMES[provider] ?? provider,
        category: ESIGN_CATEGORY,
        connectorTypeId: typeId,
        config: keys as Prisma.InputJsonValue,
        isDefault: false,
        isActive: false,
        useHostedCredentials: true,
        createdById: HOSTED_ESIGN_MARKER,
      },
      include: typeInclude,
    });
    return this.toRow(row);
  }

  /** Plain config for delivery (webhook URL as stored). */
  async getDecryptedConfig(
    id: string,
  ): Promise<Record<string, unknown> | null> {
    const row = await this.findById(id);
    if (!row || !row.isActive) return null;
    return row.config;
  }

  async list(params: {
    page?: number;
    limit?: number;
    search?: string;
    category?: string;
    connectorType?: string;
    active?: boolean;
  }): Promise<{
    data: ConnectorRow[];
    total: number;
    page: number;
    limit: number;
  }> {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(100, Math.max(1, params.limit ?? 50));
    const where = {
      ...(params.category ? { category: params.category } : {}),
      ...(params.connectorType
        ? { connectorType: { code: params.connectorType } }
        : {}),
      ...(params.active != null ? { isActive: params.active } : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              {
                name: {
                  contains: params.search.trim(),
                  mode: 'insensitive' as const,
                },
              },
              {
                description: {
                  contains: params.search.trim(),
                  mode: 'insensitive' as const,
                },
              },
            ],
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      this.db.connector.count({ where }),
      this.db.connector.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: typeInclude,
      }),
    ]);

    return {
      data: rows.map((r) => this.toRow(r)),
      total,
      page,
      limit,
    };
  }

  async create(input: {
    name: string;
    category: string;
    connectorType: string;
    connectorTypeId?: string;
    description?: string | null;
    config: Record<string, unknown>;
    isDefault?: boolean;
    isActive?: boolean;
    useHostedCredentials?: boolean;
    createdById?: string;
  }): Promise<ConnectorRow> {
    const isEsign = input.category === ESIGN_CATEGORY;
    const isDefault = isEsign ? false : (input.isDefault ?? false);
    const isActive = input.isActive ?? true;
    const useHostedCredentials = input.useHostedCredentials ?? false;
    const typeId =
      input.connectorTypeId ??
      (await this.resolveTypeIdByCode(input.connectorType));
    if (!typeId) {
      throw new Error(`Unknown connector type: ${input.connectorType}`);
    }

    return this.db.$transaction(async (tx) => {
      if (isEsign && isActive) {
        await tx.connector.updateMany({
          where: { category: ESIGN_CATEGORY, isActive: true },
          data: { isActive: false, isDefault: false },
        });
      } else if (isDefault && isActive) {
        await tx.connector.updateMany({
          where: {
            connectorTypeId: typeId,
            isDefault: true,
            isActive: true,
          },
          data: { isDefault: false },
        });
      }

      const row = await tx.connector.create({
        data: {
          name: input.name,
          category: input.category,
          connectorTypeId: typeId,
          description: input.description ?? null,
          config: input.config as Prisma.InputJsonValue,
          isDefault,
          isActive,
          useHostedCredentials,
          createdById: input.createdById ?? null,
          updatedById: input.createdById ?? null,
        },
        include: typeInclude,
      });
      return this.toRow(row);
    });
  }

  async update(
    id: string,
    input: {
      name?: string;
      category?: string;
      connectorType?: string;
      connectorTypeId?: string;
      description?: string | null;
      config?: Record<string, unknown>;
      isDefault?: boolean;
      isActive?: boolean;
      useHostedCredentials?: boolean;
      updatedById?: string;
    },
  ): Promise<ConnectorRow | null> {
    const existing = await this.db.connector.findUnique({
      where: { id },
      include: typeInclude,
    });
    if (!existing) return null;

    let connectorTypeId = existing.connectorTypeId;
    if (input.connectorTypeId) {
      connectorTypeId = input.connectorTypeId;
    } else if (input.connectorType) {
      const resolved = await this.resolveTypeIdByCode(input.connectorType);
      if (!resolved) return null;
      connectorTypeId = resolved;
    }
    const category = input.category ?? existing.category;
    const isEsign = category === ESIGN_CATEGORY;
    const isDefault = isEsign ? false : (input.isDefault ?? existing.isDefault);
    const isActive = input.isActive ?? existing.isActive;

    let nextConfig = asConfig(existing.config);
    if (input.config) {
      const merged = { ...nextConfig };
      for (const [k, v] of Object.entries(input.config)) {
        if (SECRET_KEYS.has(k) && (v == null || String(v).trim() === '')) {
          continue;
        }
        merged[k] = v;
      }
      nextConfig = merged;
    }

    return this.db.$transaction(async (tx) => {
      if (isEsign && isActive) {
        await tx.connector.updateMany({
          where: {
            category: ESIGN_CATEGORY,
            isActive: true,
            NOT: { id },
          },
          data: { isActive: false, isDefault: false },
        });
      } else if (isDefault && isActive) {
        await tx.connector.updateMany({
          where: {
            connectorTypeId,
            isDefault: true,
            isActive: true,
            NOT: { id },
          },
          data: { isDefault: false },
        });
      }

      const row = await tx.connector.update({
        where: { id },
        data: {
          ...(input.name != null ? { name: input.name } : {}),
          ...(input.category != null ? { category: input.category } : {}),
          ...(input.connectorType != null || input.connectorTypeId != null
            ? { connectorTypeId }
            : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.config
            ? { config: nextConfig as Prisma.InputJsonValue }
            : {}),
          ...(input.isDefault != null || isEsign ? { isDefault } : {}),
          ...(input.isActive != null ? { isActive: input.isActive } : {}),
          ...(input.useHostedCredentials != null
            ? { useHostedCredentials: input.useHostedCredentials }
            : {}),
          updatedById: input.updatedById ?? null,
        },
        include: typeInclude,
      });
      return this.toRow(row);
    });
  }

  async softDelete(id: string): Promise<boolean> {
    const existing = await this.db.connector.findUnique({ where: { id } });
    if (!existing) return false;
    await this.db.connector.update({
      where: { id },
      data: { isActive: false, isDefault: false },
    });
    return true;
  }

  toClientDto(row: ConnectorRow) {
    return {
      id: row.id,
      name: row.name,
      category: row.category,
      connectorType: row.connectorType,
      connectorTypeId: row.connectorTypeId,
      description: row.description,
      config: redactConfigForClient(row.config),
      isDefault: row.isDefault,
      isActive: row.isActive,
      useHostedCredentials: row.useHostedCredentials,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private toRow(row: DbConnector): ConnectorRow {
    return {
      id: row.id,
      name: row.name,
      category: row.category,
      connectorTypeId: row.connectorTypeId,
      connectorType: row.connectorType.code,
      description: row.description,
      config: asConfig(row.config),
      isDefault: row.isDefault,
      isActive: row.isActive,
      useHostedCredentials: row.useHostedCredentials,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      createdById: row.createdById,
      updatedById: row.updatedById,
    };
  }
}
