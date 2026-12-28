import {
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AdminPrismaService, Prisma } from '@clm/admin-database';
import { ApiError, newId } from '../common/api-error.js';
import { ClientDatabaseSyncService } from '../clients/client-database-sync.service.js';
import { assertEsignCredentials } from './assert-esign-credentials.js';
import { missingRequiredConfigKeys } from './required-config-fields.js';
import type { ConnectorSyncRow } from './sync-connectors.js';

const connectorInclude = {
  connectorType: true,
} as const;

@Injectable()
export class ConnectorsService {
  constructor(
    private readonly db: AdminPrismaService,
    private readonly clientDbSync: ClientDatabaseSyncService,
  ) {}

  listTypes() {
    return this.db.adminConnectorType.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async listTenantConnectors(tenantId: string) {
    await this.requireTenant(tenantId);
    const [types, rows] = await Promise.all([
      this.db.adminConnectorType.findMany({
        where: { isActive: true, isIntegrated: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.db.adminConnector.findMany({
        where: {
          clientId: tenantId,
          connectorType: { isIntegrated: true },
        },
        include: connectorInclude,
        orderBy: { updatedAt: 'desc' },
      }),
    ]);
    return {
      types,
      connectors: rows.map((r) => this.toDto(r)),
    };
  }

  /**
   * Toggle Active in admin only. Does not write the tenant DB — Sync required after.
   */
  async setActiveByType(
    tenantId: string,
    connectorTypeId: string,
    body: { isActive: boolean; config?: Record<string, unknown> },
    actorId?: string,
  ) {
    const tenant = await this.requireTenant(tenantId);
    const type = await this.db.adminConnectorType.findFirst({
      where: { id: connectorTypeId, isActive: true, isIntegrated: true },
    });
    if (!type) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Connector type was not found.');
    }

    const existing = await this.db.adminConnector.findFirst({
      where: { clientId: tenantId, connectorTypeId: type.id },
      include: connectorInclude,
    });

    const incomingConfig = body.config ? asConfig(body.config) : undefined;
    const nextConfig = {
      ...(existing ? asConfig(existing.config) : {}),
      ...(incomingConfig ?? {}),
    };

    if (body.isActive && type.hasDefaultConfig) {
      const missing = missingRequiredConfigKeys(type.code, nextConfig);
      if (missing.length) {
        throw new ApiError(
          'VALIDATION_ERROR',
          `Missing required fields: ${missing.join(', ')}`,
        );
      }
    }
    // Deactivate sends no config, so a bad key cannot block turning Active off.
    if (type.hasDefaultConfig && (body.isActive || incomingConfig)) {
      await assertEsignCredentials(type.code, nextConfig);
    }

    const row = existing
      ? await this.db.adminConnector.update({
          where: { id: existing.id },
          data: {
            isActive: body.isActive,
            isSynced: false,
            ...(incomingConfig
              ? { config: nextConfig as Prisma.InputJsonValue }
              : {}),
            updatedById: actorId ?? null,
          },
          include: connectorInclude,
        })
      : await this.db.adminConnector.create({
          data: {
            id: newId('conn'),
            clientId: tenant.id,
            connectorTypeId: type.id,
            name: type.label,
            category: type.category,
            description: type.description,
            config: nextConfig as Prisma.InputJsonValue,
            isDefault: false,
            isActive: body.isActive,
            isSynced: false,
            useHostedCredentials: type.hasDefaultConfig,
            createdById: actorId ?? null,
            updatedById: actorId ?? null,
          },
          include: connectorInclude,
        });

    return this.toDto(row);
  }

  /**
   * Push admin connector state to the tenant DB (asymmetric activate/deactivate rules).
   */
  async syncByType(
    tenantId: string,
    connectorTypeId: string,
    body?: { config?: Record<string, unknown> },
    actorId?: string,
  ) {
    const tenant = await this.requireTenant(tenantId);
    const type = await this.db.adminConnectorType.findFirst({
      where: { id: connectorTypeId, isActive: true, isIntegrated: true },
    });
    if (!type) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Connector type was not found.');
    }

    let row = await this.db.adminConnector.findFirst({
      where: { clientId: tenantId, connectorTypeId: type.id },
      include: connectorInclude,
    });
    if (!row) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Set Active on or off before syncing this connector type.',
      );
    }

    const incomingConfig = body?.config ? asConfig(body.config) : undefined;
    const mergedConfig = {
      ...asConfig(row.config),
      ...(incomingConfig ?? {}),
    };
    if (row.isActive && type.hasDefaultConfig) {
      const missing = missingRequiredConfigKeys(type.code, mergedConfig);
      if (missing.length) {
        throw new ApiError(
          'VALIDATION_ERROR',
          `Missing required fields: ${missing.join(', ')}`,
        );
      }
      await assertEsignCredentials(type.code, mergedConfig);
    }
    if (incomingConfig) {
      row = await this.db.adminConnector.update({
        where: { id: row.id },
        data: {
          config: mergedConfig as Prisma.InputJsonValue,
          isSynced: false,
          updatedById: actorId ?? null,
        },
        include: connectorInclude,
      });
    }

    const config = asConfig(row.config);

    const syncConnector: ConnectorSyncRow | null =
      type.hasDefaultConfig && row.isActive
        ? {
            id: row.id,
            connectorTypeId: type.id,
            name: row.name,
            category: row.category,
            description: row.description,
            config,
            useHostedCredentials: true,
          }
        : null;

    try {
      const infra = await this.resolveInfra(tenant.slug);
      await this.clientDbSync.syncConnectorsDirectly({
        tenantSlug: tenant.slug,
        secretArn: infra?.databaseSecretArn,
        awsRegion: infra?.awsRegion || tenant.region.code,
        dbClusterIdentifier: infra?.dbClusterIdentifier,
        type: {
          id: type.id,
          code: type.code,
          category: type.category,
          label: type.label,
          description: type.description,
          hasDefaultConfig: type.hasDefaultConfig,
          isActive: row.isActive,
          sortOrder: type.sortOrder,
        },
        connector: syncConnector,
      });
    } catch (err) {
      throw new ServiceUnavailableException(
        `Connector sync to ${tenant.slug} failed: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }

    const synced = await this.db.adminConnector.update({
      where: { id: row.id },
      data: { isSynced: true, updatedById: actorId ?? null },
      include: connectorInclude,
    });
    return this.toDto(synced);
  }

  private async resolveInfra(slug: string) {
    const client = await this.db.client.findFirst({
      where: { slug },
      include: {
        infrastructures: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    return client?.infrastructures[0] ?? null;
  }

  private async requireTenant(tenantId: string) {
    const tenant = await this.db.tenant.findFirst({
      where: { id: tenantId, isActive: true },
      select: {
        id: true,
        slug: true,
        region: { select: { code: true } },
      },
    });
    if (!tenant) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Tenant was not found.');
    }
    return tenant;
  }

  private toDto(row: {
    id: string;
    clientId: string;
    connectorTypeId: string;
    name: string;
    category: string;
    description: string | null;
    config: unknown;
    isDefault: boolean;
    isActive: boolean;
    isSynced: boolean;
    useHostedCredentials: boolean;
    createdAt: Date;
    updatedAt: Date;
    connectorType: {
      id: string;
      code: string;
      category: string;
      label: string;
      hasDefaultConfig: boolean;
    };
  }) {
    return {
      id: row.id,
      clientId: row.clientId,
      connectorTypeId: row.connectorTypeId,
      name: row.name,
      category: row.category,
      description: row.description,
      config: asConfig(row.config),
      isDefault: row.isDefault,
      isActive: row.isActive,
      isSynced: row.isSynced,
      useHostedCredentials: row.useHostedCredentials,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      connectorType: {
        id: row.connectorType.id,
        code: row.connectorType.code,
        category: row.connectorType.category,
        label: row.connectorType.label,
        hasDefaultConfig: row.connectorType.hasDefaultConfig,
      },
    };
  }
}

function asConfig(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}
