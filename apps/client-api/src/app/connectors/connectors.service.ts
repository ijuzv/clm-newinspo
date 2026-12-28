import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ConnectorRepository,
  HOSTED_ESIGN_MARKER,
  type ConnectorRow,
} from '@clm/notification-tenant';
import { PrismaService } from '@clm/client-database';
import {
  asEsignProvider,
  overlayHostedEsignConfig,
  stripEsignSecrets,
  testEsignCredentials,
} from '@clm/esign';

import {
  categoryMeta,
  isEsignConnectorType,
} from './connectors.catalog.js';
import { EsignProviderMigrateService } from './esign-provider-migrate.service.js';
import { getEsignMigrateJob } from './esign-migrate-jobs.js';

function resolveApiOrigin(): string {
  const raw = (
    process.env.CLM_API_PUBLIC_URL ??
    process.env.CLM_API_BASE_URL ??
    process.env.API_PUBLIC_URL ??
    'http://localhost:3000'
  )
    .trim()
    .replace(/\/$/, '');
  return raw.replace(/\/api$/i, '');
}

const ESIGN_SECRET_KEYS = new Set([
  'apiKey',
  'webhookSecret',
  'rsaPrivateKey',
  'webhookHmacKey',
]);

function isBlankSecret(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value !== 'string') return false;
  const t = value.trim();
  return t === '' || t === '••••••••';
}

/** Empty password fields on edit keep the stored secret. */
function keepStoredSecrets(
  incoming: Record<string, unknown>,
  stored: Record<string, unknown>,
): Record<string, unknown> {
  const out = { ...stored, ...incoming };
  for (const key of ESIGN_SECRET_KEYS) {
    if (isBlankSecret(out[key]) && stored[key] != null) {
      out[key] = stored[key];
    }
  }
  return out;
}

function webhookListenerUrl(
  connectorType: string,
  id: string,
): string | null {
  if (!isEsignConnectorType(connectorType)) return null;
  return `${resolveApiOrigin()}/api/esign/webhooks/${connectorType}/${id}`;
}

type EsignSaveBody = {
  name?: string;
  category?: string;
  connectorType?: string;
  description?: string;
  config?: Record<string, unknown>;
  isDefault?: boolean;
  active?: boolean;
  useHostedCredentials?: boolean;
};

@Injectable()
export class ConnectorsService {
  constructor(
    private readonly connectors: ConnectorRepository,
    private readonly prisma: PrismaService,
    private readonly esignMigrate: EsignProviderMigrateService,
  ) {}

  async categories() {
    const types = await this.connectors.listActiveTypes();
    const seen = new Set<string>();
    const data: Array<{
      code: string;
      label: string;
      description: string;
    }> = [];
    for (const t of types) {
      if (seen.has(t.category)) continue;
      seen.add(t.category);
      const meta = categoryMeta(t.category);
      data.push({
        code: t.category,
        label: meta.label,
        description: meta.description,
      });
    }
    return { data };
  }

  async types() {
    const types = await this.connectors.listActiveTypes();
    return {
      data: types.map((t) => ({
        code: t.code,
        category: t.category,
        label: t.label,
        description: t.description ?? '',
        hasDefaultConfig: t.hasDefaultConfig,
        id: t.id,
      })),
    };
  }

  async list(params: {
    page?: number;
    limit?: number;
    search?: string;
    category?: string;
    connectorType?: string;
    active?: boolean;
  }) {
    const result = await this.connectors.list(params);
    return {
      data: result.data.map((r) => this.toClient(r)),
      total: result.total,
      page: result.page,
      limit: result.limit,
    };
  }

  async getById(id: string) {
    const row = await this.connectors.findById(id);
    if (!row || !row.isActive) {
      throw new NotFoundException('Connector not found');
    }
    return { data: this.toClient(row) };
  }

  async testEsign(body: {
    connectorType: string;
    useHostedCredentials?: boolean;
    config?: Record<string, unknown>;
    connectorId?: string;
  }) {
    let config = body.config ?? {};
    const connectorId = body.connectorId?.trim();
    if (connectorId) {
      const existing = await this.connectors.findById(connectorId);
      if (existing) config = keepStoredSecrets(config, existing.config);
    }
    await this.assertEsignCredentials(body.connectorType, {
      useHostedCredentials: !!body.useHostedCredentials,
      config,
    });
    return { ok: true };
  }

  async inFlightCount(fromConnectorId?: string) {
    const id =
      fromConnectorId?.trim() ||
      (await this.connectors.findDefaultActiveByCategory('esign'))?.id;
    if (!id) return { count: 0 };
    const count = await this.esignMigrate.countInFlight(id);
    return { count };
  }

  getMigration(id: string) {
    const job = getEsignMigrateJob(id);
    if (!job) throw new NotFoundException('Migration job not found');
    return {
      total: job.total,
      migrated: job.migrated,
      failedIds: job.failedIds,
      status: job.status,
    };
  }

  async create(
    body: {
      name: string;
      category: string;
      connectorType: string;
      description?: string;
      config: Record<string, unknown>;
      isDefault?: boolean;
      active?: boolean;
      useHostedCredentials?: boolean;
    },
    userId?: string,
  ) {
    await this.assertCatalog(body.category, body.connectorType);
    if (!body.name?.trim()) {
      throw new BadRequestException('name is required');
    }
    if (this.esignMigrate.isBusy() && body.category === 'esign') {
      throw new BadRequestException(
        'An e-sign provider switch is already running',
      );
    }
    const hosted = !!body.useHostedCredentials;
    if (body.category === 'esign' && hosted) {
      return this.activateHosted(body.connectorType, userId);
    }
    const previous = await this.connectors.findDefaultActiveByCategory('esign');
    if (body.category === 'esign') {
      await this.assertEsignCredentials(body.connectorType, {
        useHostedCredentials: hosted,
        config: body.config ?? {},
      });
    }
    const config =
      body.category === 'esign' && hosted
        ? stripEsignSecrets(body.config ?? {})
        : (body.config ?? {});

    const row = await this.connectors.create({
      name: body.name.trim(),
      category: body.category,
      connectorType: body.connectorType,
      description: body.description ?? null,
      config,
      isDefault: body.isDefault,
      isActive: body.active ?? true,
      useHostedCredentials: hosted,
      createdById: userId,
    });

    let migrationJobId: string | undefined;
    if (
      body.category === 'esign' &&
      (body.active ?? true) &&
      previous &&
      previous.id !== row.id
    ) {
      const started = await this.esignMigrate.start({
        fromConnectorId: previous.id,
        toConnectorId: row.id,
      });
      migrationJobId = started.migrationJobId;
    }

    return { message: 'Connector created', id: row.id, migrationJobId };
  }

  async update(
    id: string,
    body: EsignSaveBody,
    userId?: string,
  ) {
    const existing = await this.connectors.findById(id);
    if (!existing) throw new NotFoundException('Connector not found');

    const category = body.category ?? existing.category;
    const connectorType = body.connectorType ?? existing.connectorType;
    const nextActive = body.active ?? existing.isActive;
    const hosted =
      body.useHostedCredentials ?? existing.useHostedCredentials;

    if (this.esignMigrate.isBusy() && category === 'esign') {
      throw new BadRequestException(
        'An e-sign provider switch is already running',
      );
    }

    const switchingEsign =
      category === 'esign' &&
      nextActive &&
      (existing.id !==
        (await this.connectors.findDefaultActiveByCategory('esign'))?.id ||
        hosted !== existing.useHostedCredentials ||
        connectorType !== existing.connectorType);

    if (body.active === false && !switchingEsign) {
      await this.assertNoOpenEsignEnvelopes(id);
    }
    if (body.category || body.connectorType) {
      await this.assertCatalog(category, connectorType);
    }

    const isSeeded = existing.createdById === HOSTED_ESIGN_MARKER;
    if (category === 'esign' && nextActive && hosted) {
      const target = await this.connectors.findHosted(connectorType);
      if (target?.id !== id) return this.activateHosted(connectorType, userId);
    }
    if (isSeeded && body.useHostedCredentials === false) {
      // Hosted keys are never overwritten: own keys go into a new connector.
      return this.create(
        {
          name: body.name?.trim() || existing.name,
          category: 'esign',
          connectorType,
          description: body.description,
          config: body.config ?? {},
          active: body.active ?? true,
          useHostedCredentials: false,
        },
        userId,
      );
    }

    if (category === 'esign' && nextActive) {
      await this.assertEsignCredentials(connectorType, {
        useHostedCredentials: hosted,
        config: keepStoredSecrets(body.config ?? {}, existing.config),
      });
    }

    const previousActive =
      await this.connectors.findDefaultActiveByCategory('esign');
    const voidSnapshot =
      category === 'esign' && hosted !== existing.useHostedCredentials
        ? await this.esignMigrate.snapshotVoidConnector(existing)
        : undefined;

    const config = isSeeded
      ? undefined
      : category === 'esign' && hosted && body.config
        ? stripEsignSecrets(body.config)
        : body.config;

    const row = await this.connectors.update(id, {
      ...body,
      config,
      isActive: body.active,
      useHostedCredentials: body.useHostedCredentials,
      updatedById: userId,
    });
    if (!row) throw new NotFoundException('Connector not found');

    let migrationJobId: string | undefined;
    if (category === 'esign' && nextActive && switchingEsign) {
      const fromId =
        previousActive && previousActive.id !== row.id
          ? previousActive.id
          : row.id;
      const started = await this.esignMigrate.start({
        fromConnectorId: fromId,
        toConnectorId: row.id,
        voidConnector: fromId === row.id ? voidSnapshot : undefined,
      });
      migrationJobId = started.migrationJobId;
    }

    return { message: 'Connector updated', id: row.id, migrationJobId };
  }

  /**
   * "Use SST credentials" on: activate the seeded hosted row for this vendor instead of
   * creating a row. The repository's one-active rule deactivates the previous e-sign connector.
   */
  private async activateHosted(connectorType: string, userId?: string) {
    const hostedRow = await this.connectors.findHosted(connectorType);
    if (!hostedRow) {
      throw new BadRequestException(
        'Hosted e-sign credentials are not set up for this deployment',
      );
    }
    await this.assertEsignCredentials(connectorType, {
      useHostedCredentials: true,
      config: {},
    });
    const previous = await this.connectors.findDefaultActiveByCategory('esign');
    await this.connectors.update(hostedRow.id, {
      isActive: true,
      updatedById: userId,
    });
    let migrationJobId: string | undefined;
    if (previous && previous.id !== hostedRow.id) {
      const started = await this.esignMigrate.start({
        fromConnectorId: previous.id,
        toConnectorId: hostedRow.id,
      });
      migrationJobId = started.migrationJobId;
    }
    return { message: 'Connector updated', id: hostedRow.id, migrationJobId };
  }

  async remove(id: string) {
    await this.assertNoOpenEsignEnvelopes(id);
    const ok = await this.connectors.softDelete(id);
    if (!ok) throw new NotFoundException('Connector not found');
    return { message: 'Connector deleted', id };
  }

  private async assertEsignCredentials(
    connectorType: string,
    input: {
      useHostedCredentials: boolean;
      config: Record<string, unknown>;
    },
  ): Promise<void> {
    if (!isEsignConnectorType(connectorType)) return;
    const provider = asEsignProvider(connectorType);
    const config = input.useHostedCredentials
      ? await overlayHostedEsignConfig(this.connectors, provider, input.config)
      : input.config;
    try {
      await testEsignCredentials(provider, config);
    } catch (err) {
      throw new BadRequestException(
        err instanceof Error ? err.message : 'E-sign credentials are invalid',
      );
    }
  }

  private async assertNoOpenEsignEnvelopes(connectorId: string): Promise<void> {
    const existing = await this.connectors.findById(connectorId);
    if (!existing || !isEsignConnectorType(existing.connectorType)) return;
    const open = await this.prisma.$queryRaw<Array<{ ok: number }>>`
      SELECT 1 AS ok
      FROM signature."contractSignatures"
      WHERE "isCurrent" = true
        AND "overallStatus" IN ('Pending', 'InProgress')
        AND (
          "connectorId" = ${connectorId}
          OR EXISTS (
            SELECT 1
            FROM jsonb_each(COALESCE("approvalLevels", '{}'::jsonb)) AS e(key, val)
            WHERE (e.val ->> 'connectorId') = ${connectorId}
              AND (e.val ->> 'status') IN ('Sent', 'Signing', 'WaitingForWitness')
          )
          OR (
            ("finalCountersignature" ->> 'connectorId') = ${connectorId}
            AND ("finalCountersignature" ->> 'status') IN ('Sent', 'Signing', 'WaitingForWitness')
          )
        )
      LIMIT 1
    `;
    if (open[0]) {
      throw new BadRequestException(
        'Cannot deactivate an e-sign connector that still has open envelopes',
      );
    }
  }

  private async assertCatalog(category: string, connectorType: string) {
    const type = await this.connectors.findTypeByCode(connectorType);
    if (!type || !type.isActive) {
      throw new BadRequestException(`Unknown connector type: ${connectorType}`);
    }
    if (type.category !== category) {
      throw new BadRequestException(
        `Type ${connectorType} does not belong to category ${category}`,
      );
    }
  }

  private toClient(row: ConnectorRow) {
    // Hosted rows expose no key fields, same as the former `{}` hosted rows.
    const visible =
      row.category === 'esign' && row.useHostedCredentials
        ? { ...row, config: stripEsignSecrets(row.config) }
        : row;
    return {
      ...this.connectors.toClientDto(visible),
      webhookListenerUrl: webhookListenerUrl(row.connectorType, row.id),
    };
  }
}

export type { ConnectorRow };
