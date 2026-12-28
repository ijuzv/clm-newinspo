import { Injectable, Logger } from '@nestjs/common';
import {
  GetSecretValueCommand,
  SecretsManagerClient,
} from '@aws-sdk/client-secrets-manager';
import { hashPassword } from 'better-auth/crypto';
import pg from 'pg';
import { newId } from '../common/api-error.js';
import {
  upsertGuides,
  type GuideSyncCollection,
} from '../guides/sync-guides.js';
import {
  upsertConnectorSync,
  type ConnectorSyncRow,
  type ConnectorTypeSync,
} from '../connectors/sync-connectors.js';

const { Client } = pg;

/** Remaining catalog addons that sync as components (not modules). Ask AI is module ask_ai. */
const ADDON_COMPONENT_CODES = new Set(['add_on_ai_summary']);
const ALWAYS_OFF_MODULES = new Set(['ai_dashboard']);
const TENANT_ADMIN_ROLE_CODE = 'admin';
const GENERAL_DEPARTMENT_CODE = 'general';
const BOOTSTRAP_PASSWORD = 'admin123';

export interface SyncTenantSnapshot {
  displayId: string;
  name: string;
  email: string;
  slug: string;
  domain: string | null;
  logoId: string | null;
  regionCode: string | null;
  userSeats: number;
  blobStorageGb: number;
  status: string;
  isActive: boolean;
  description: string | null;
  businessUseCase: string | null;
  expectedUserCount: number | null;
  termsAcceptedAt: Date | string | null;
  rejectionReason: string | null;
}

/** full = first-time / provisioned bootstrap; entitlements = active tenant updates */
export type ClientSyncMode = 'full' | 'entitlements';

export interface SyncFeaturesParams {
  tenantSlug: string;
  secretArn?: string | null;
  awsRegion?: string | null;
  dbClusterIdentifier?: string | null;
  tenant: SyncTenantSnapshot;
  featureCodes: string[];
  moduleCodes: string[];
  addonCodes: string[];
  /** Defaults to full (role + user bootstrap). */
  mode?: ClientSyncMode;
}

export interface SyncResult {
  success: boolean;
  featuresUpdated: number;
  modulesUpdated: number;
  addonsUpdated: number;
  componentsUpdated: number;
  roleCreated: boolean;
  userCreated: boolean;
  message: string;
}

type FeatureRow = { id: string; code: string; isActive: boolean };
type ModuleRow = { id: string; code: string; isActive: boolean };
type ComponentRow = {
  id: string;
  moduleId: string;
  code: string;
  isActive: boolean;
};

@Injectable()
export class ClientDatabaseSyncService {
  private readonly logger = new Logger(ClientDatabaseSyncService.name);

  /**
   * Connects directly to the client's PostgreSQL database on demand,
   * syncs tenant snapshot + entitlements (+ tenant_admin bootstrap in full mode),
   * and immediately closes the connection.
   */
  async syncFeaturesDirectly(params: SyncFeaturesParams): Promise<SyncResult> {
    const {
      tenantSlug,
      secretArn,
      awsRegion,
      dbClusterIdentifier,
      tenant,
      featureCodes,
      moduleCodes,
      addonCodes,
      mode = 'full',
    } = params;

    this.logger.log(
      `Starting direct client DB sync for tenant "${tenantSlug}" mode=${mode} (secretArn: ${secretArn || 'none'})...`,
    );

    const clientConfig = await this.resolveDbConfig({
      secretArn,
      awsRegion,
      dbClusterIdentifier,
    });

    const client = new Client(clientConfig);

    try {
      await client.connect();
      this.logger.log(
        `Connected to client database on host "${clientConfig.host}:${clientConfig.port}" (${clientConfig.database})`,
      );

      await client.query('BEGIN');

      const desiredFeatures = new Set(featureCodes);
      const desiredModules = new Set(moduleCodes);
      const desiredAddons = new Set(addonCodes);

      // 1. Upsert tenant snapshot → master.tenants
      await this.upsertMasterTenant(client, tenant);
      this.logger.log(`[sync] upserted master.tenants for slug="${tenant.slug}"`);

      // 2. Features by code
      const featuresUpdated = await this.syncFeatures(
        client,
        desiredFeatures,
      );
      this.logger.log(`[sync] features updated=${featuresUpdated}`);

      // 3. Modules by code
      const { modulesUpdated, activeModuleIds } = await this.syncModules(
        client,
        desiredModules,
      );
      this.logger.log(
        `[sync] modules updated=${modulesUpdated}, activeModuleIds=${activeModuleIds.size}`,
      );

      // 4. Components for active modules (+ addons)
      const { rows: components } = await client.query<ComponentRow>(
        'SELECT id, "moduleId", code, "isActive" FROM "userAccess"."components"',
      );
      const { componentsUpdated, addonsUpdated, activeComponents } =
        await this.syncComponents(
          client,
          components,
          activeModuleIds,
          desiredAddons,
        );
      this.logger.log(
        `[sync] componentsUpdated=${componentsUpdated}, addonsUpdated=${addonsUpdated}, activePermissions=${activeComponents.length}`,
      );

      // 5. Map active permissions onto tenant_admin (always — entitlements change needs this)
      const { roleId, roleCreated } = await this.ensureTenantAdminRole(client);
      this.logger.log(
        `[sync] tenant_admin roleId=${roleId} roleCreated=${roleCreated}`,
      );
      await this.syncRolePermissions(client, roleId, activeComponents);
      this.logger.log(
        `[sync] rolePermissions synced for ${activeComponents.length} active components`,
      );

      // 6. Bootstrap tenant admin user only on first / full sync
      let userCreated = false;
      if (mode === 'full') {
        userCreated = await this.ensureTenantAdminUser(
          client,
          tenant,
          roleId,
        );
        this.logger.log(
          `[sync] userCreated=${userCreated} email=${tenant.email}`,
        );
      } else {
        this.logger.log(
          `[sync] skipping user bootstrap (mode=entitlements) email=${tenant.email}`,
        );
      }

      await client.query('COMMIT');
      this.logger.log(`[sync] COMMIT ok for tenant "${tenantSlug}"`);

      const message = `Successfully synced to client DB (${mode}): ${desiredFeatures.size} features, ${desiredModules.size} modules (${featuresUpdated} features changed, ${modulesUpdated} modules changed, ${componentsUpdated} components changed). roleCreated=${roleCreated}, userCreated=${userCreated}.`;
      this.logger.log(message);

      return {
        success: true,
        featuresUpdated,
        modulesUpdated,
        addonsUpdated,
        componentsUpdated,
        roleCreated,
        userCreated,
        message,
      };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      this.logger.error(
        `Direct client DB sync failed for tenant "${tenantSlug}":`,
        err,
      );
      throw err;
    } finally {
      await client.end().catch((endErr) => {
        this.logger.warn(
          `Error closing client DB connection for "${tenantSlug}":`,
          endErr,
        );
      });
      this.logger.log(`Closed client DB connection for tenant "${tenantSlug}".`);
    }
  }

  /**
   * Copies published guide collections into one tenant database.
   * Does not touch features, modules, roles, or users.
   */
  async syncGuidesDirectly(params: {
    tenantSlug: string;
    secretArn?: string | null;
    awsRegion?: string | null;
    dbClusterIdentifier?: string | null;
    /** Tenant DocumentQueue name/URL from TenantInfrastructure.sqsQueueName. */
    sqsQueueName?: string | null;
    collections: GuideSyncCollection[];
  }): Promise<void> {
    const { enqueueGuideArticleEmbeds } = await import(
      '../guides/enqueue-guide-embed.js'
    );
    const clientConfig = await this.resolveDbConfig(params);
    const client = new Client(clientConfig);
    let syncedArticleIds: string[] = [];
    try {
      await client.connect();
      await client.query('BEGIN');
      const result = await upsertGuides(client, params.collections);
      syncedArticleIds = result.syncedArticleIds;
      await client.query('COMMIT');
      this.logger.log(`[guides] synced ${params.collections.length} collections to "${params.tenantSlug}"`);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      this.logger.error(
        `Guide sync failed for tenant "${params.tenantSlug}":`,
        err,
      );
      throw err;
    } finally {
      await client.end().catch(() => undefined);
    }
    try {
      await enqueueGuideArticleEmbeds({
        tenantSlug: params.tenantSlug,
        articleIds: syncedArticleIds,
        secretArn: params.secretArn,
        databaseHost:
          typeof clientConfig.host === 'string' ? clientConfig.host : null,
        queueNameOrUrl: params.sqsQueueName,
      });
    } catch (err) {
      this.logger.error(
        `Guide embed enqueue failed for "${params.tenantSlug}": ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  async syncConnectorsDirectly(params: {
    tenantSlug: string;
    secretArn?: string | null;
    awsRegion?: string | null;
    dbClusterIdentifier?: string | null;
    type: ConnectorTypeSync;
    connector: ConnectorSyncRow | null;
  }): Promise<void> {
    const clientConfig = await this.resolveDbConfig(params);
    const client = new Client(clientConfig);
    try {
      await client.connect();
      await client.query('BEGIN');
      await upsertConnectorSync(client, params.type, params.connector);
      await client.query('COMMIT');
      this.logger.log(
        `[connectors] synced type ${params.type.code} to "${params.tenantSlug}" active=${params.type.isActive}`,
      );
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      this.logger.error(
        `Connector sync failed for tenant "${params.tenantSlug}":`,
        err,
      );
      throw err;
    } finally {
      await client.end().catch(() => undefined);
    }
  }

  private async upsertMasterTenant(
    client: pg.Client,
    tenant: SyncTenantSnapshot,
  ): Promise<void> {
    const termsAcceptedAt = tenant.termsAcceptedAt
      ? new Date(tenant.termsAcceptedAt)
      : null;

    await client.query(
      `INSERT INTO master.tenants (
         id, "displayId", name, email, slug, domain, "logoId", "regionCode",
         "userSeats", "blobStorageGb", status, "isActive", description,
         "businessUseCase", "expectedUserCount", "termsAcceptedAt", "rejectionReason",
         "createdAt", "updatedAt"
       ) VALUES (
         gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7,
         $8, $9, $10, $11, $12,
         $13, $14, $15, $16,
         NOW(), NOW()
       )
       ON CONFLICT (slug) DO UPDATE SET
         "displayId" = EXCLUDED."displayId",
         name = EXCLUDED.name,
         email = EXCLUDED.email,
         domain = EXCLUDED.domain,
         "logoId" = EXCLUDED."logoId",
         "regionCode" = EXCLUDED."regionCode",
         "userSeats" = EXCLUDED."userSeats",
         "blobStorageGb" = EXCLUDED."blobStorageGb",
         status = EXCLUDED.status,
         "isActive" = EXCLUDED."isActive",
         description = EXCLUDED.description,
         "businessUseCase" = EXCLUDED."businessUseCase",
         "expectedUserCount" = EXCLUDED."expectedUserCount",
         "termsAcceptedAt" = EXCLUDED."termsAcceptedAt",
         "rejectionReason" = EXCLUDED."rejectionReason",
         "updatedAt" = NOW()`,
      [
        tenant.displayId,
        tenant.name,
        tenant.email,
        tenant.slug,
        tenant.domain,
        tenant.logoId,
        tenant.regionCode,
        tenant.userSeats,
        tenant.blobStorageGb,
        tenant.status,
        tenant.isActive,
        tenant.description,
        tenant.businessUseCase,
        tenant.expectedUserCount,
        termsAcceptedAt,
        tenant.rejectionReason,
      ],
    );
  }

  private async syncFeatures(
    client: pg.Client,
    desiredFeatures: Set<string>,
  ): Promise<number> {
    const { rows: features } = await client.query<FeatureRow>(
      'SELECT id, code, "isActive" FROM "userAccess"."features"',
    );

    let featuresUpdated = 0;
    for (const f of features) {
      const shouldBeActive = desiredFeatures.has(f.code);
      if (f.isActive === shouldBeActive) continue;
      await client.query(
        'UPDATE "userAccess"."features" SET "isActive" = $1, "updatedAt" = NOW() WHERE id = $2',
        [shouldBeActive, f.id],
      );
      featuresUpdated++;
    }
    return featuresUpdated;
  }

  private async syncModules(
    client: pg.Client,
    desiredModules: Set<string>,
  ): Promise<{ modulesUpdated: number; activeModuleIds: Set<string> }> {
    const { rows: modules } = await client.query<ModuleRow>(
      'SELECT id, code, "isActive" FROM "userAccess"."modules"',
    );

    const activeModuleIds = new Set<string>();
    let modulesUpdated = 0;

    for (const m of modules) {
      let shouldBeActive = desiredModules.has(m.code);
      if (ALWAYS_OFF_MODULES.has(m.code)) {
        shouldBeActive = false;
      }

      if (shouldBeActive) {
        activeModuleIds.add(m.id);
      }

      if (m.isActive === shouldBeActive) continue;
      await client.query(
        'UPDATE "userAccess"."modules" SET "isActive" = $1, "updatedAt" = NOW() WHERE id = $2',
        [shouldBeActive, m.id],
      );
      modulesUpdated++;
    }

    return { modulesUpdated, activeModuleIds };
  }

  private isAddonComponent(code: string): boolean {
    return code.startsWith('add_on_') || ADDON_COMPONENT_CODES.has(code);
  }

  private async syncComponents(
    client: pg.Client,
    components: ComponentRow[],
    activeModuleIds: Set<string>,
    desiredAddons: Set<string>,
  ): Promise<{
    componentsUpdated: number;
    addonsUpdated: number;
    activeComponents: ComponentRow[];
  }> {
    let componentsUpdated = 0;
    let addonsUpdated = 0;
    const activeComponents: ComponentRow[] = [];

    for (const c of components) {
      const isAddon = this.isAddonComponent(c.code);
      const shouldBeActive = isAddon
        ? desiredAddons.has(c.code)
        : activeModuleIds.has(c.moduleId);

      if (c.isActive !== shouldBeActive) {
        await client.query(
          'UPDATE "userAccess"."components" SET "isActive" = $1, "updatedAt" = NOW() WHERE id = $2',
          [shouldBeActive, c.id],
        );
        componentsUpdated++;
        if (isAddon) addonsUpdated++;
      }

      if (shouldBeActive) {
        activeComponents.push({ ...c, isActive: true });
      }
    }

    return { componentsUpdated, addonsUpdated, activeComponents };
  }

  private async ensureTenantAdminRole(
    client: pg.Client,
  ): Promise<{ roleId: string; roleCreated: boolean }> {
    const { rows: existing } = await client.query<{ id: string }>(
      `SELECT id FROM "userAccess"."roles" WHERE code = $1 LIMIT 1`,
      [TENANT_ADMIN_ROLE_CODE],
    );

    if (existing[0]) {
      await client.query(
        `UPDATE "userAccess"."roles"
         SET name = $1, description = $2, "isActive" = true, "updatedAt" = NOW()
         WHERE id = $3`,
        // ponytail: report SQL still matches lower(name)='admin'; keep display name Admin until those use code
        ['Admin', 'Tenant Admin', existing[0].id],
      );
      return { roleId: existing[0].id, roleCreated: false };
    }

    const { rows: created } = await client.query<{ id: string }>(
      `INSERT INTO "userAccess"."roles"
         (id, name, code, description, "isActive", "isSystemRole", "createdAt", "updatedAt")
       VALUES (gen_random_uuid(), $1, $2, $3, true, true, NOW(), NOW())
       RETURNING id`,
      ['Admin', TENANT_ADMIN_ROLE_CODE, 'Tenant Admin'],
    );

    return { roleId: created[0].id, roleCreated: true };
  }

  private async syncRolePermissions(
    client: pg.Client,
    roleId: string,
    activeComponents: ComponentRow[],
  ): Promise<void> {
    const activeIds = activeComponents.map((c) => c.id);

    // Deactivate permissions for components that are no longer active
    if (activeIds.length === 0) {
      await client.query(
        `UPDATE "userAccess"."rolePermissions"
         SET "isActive" = false, "updatedAt" = NOW()
         WHERE "roleId" = $1`,
        [roleId],
      );
    } else {
      await client.query(
        `UPDATE "userAccess"."rolePermissions"
         SET "isActive" = false, "updatedAt" = NOW()
         WHERE "roleId" = $1
           AND NOT ("componentId" = ANY($2::uuid[]))`,
        [roleId, activeIds],
      );
    }

    for (const c of activeComponents) {
      await client.query(
        `INSERT INTO "userAccess"."rolePermissions"
           ("id", "roleId", "moduleId", "componentId", "isActive", "createdAt", "updatedAt")
         VALUES (gen_random_uuid(), $1, $2, $3, true, NOW(), NOW())
         ON CONFLICT ("roleId", "moduleId", "componentId")
         DO UPDATE SET "isActive" = true, "updatedAt" = NOW()`,
        [roleId, c.moduleId, c.id],
      );
    }
  }

  private async ensureTenantAdminUser(
    client: pg.Client,
    tenant: SyncTenantSnapshot,
    roleId: string,
  ): Promise<boolean> {
    const email = tenant.email.trim().toLowerCase();

    const { rows: existingProfiles } = await client.query<{ id: string }>(
      `SELECT id FROM "userAccess"."userProfiles" WHERE lower(email) = $1 LIMIT 1`,
      [email],
    );
    if (existingProfiles[0]) {
      this.logger.log(
        `[sync] user already exists for email=${email}, skipping bootstrap`,
      );
      return false;
    }

    const { rows: depts } = await client.query<{ id: string }>(
      `SELECT id FROM "userAccess"."departments"
       WHERE code = $1 AND "isActive" = true LIMIT 1`,
      [GENERAL_DEPARTMENT_CODE],
    );
    const departmentId = depts[0]?.id;
    if (!departmentId) {
      throw new Error(
        `Department code "${GENERAL_DEPARTMENT_CODE}" not found in tenant DB`,
      );
    }

    const { firstName, lastName } = this.splitTenantName(tenant.name);
    const passwordHash = await hashPassword(BOOTSTRAP_PASSWORD);
    const authId = newId('usr');
    const accountId = newId('acct');
    const displayName = `${firstName} ${lastName}`.trim();

    const { rows: profiles } = await client.query<{ id: string }>(
      `INSERT INTO "userAccess"."userProfiles"
         (id, "firstName", "lastName", email, "isActive", "userAccountType",
          "mustChangePassword", "createdAt", "updatedAt")
       VALUES (gen_random_uuid(), $1, $2, $3, true, 'internal', true, NOW(), NOW())
       RETURNING id`,
      [firstName, lastName, email],
    );
    const profileId = profiles[0].id;

    await client.query(
      `INSERT INTO auth."user"
         (id, name, email, "emailVerified", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, false, NOW(), NOW())`,
      [authId, displayName, email],
    );

    await client.query(
      `INSERT INTO auth.account
         (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
       VALUES ($1, $2, 'credential', $3, $4, NOW(), NOW())`,
      [accountId, email, authId, passwordHash],
    );

    await client.query(
      `INSERT INTO "userAccess"."userMappings"
         (id, "userId", "departmentId", "roleId", "isActive", "effectiveFrom",
          "createdAt", "updatedAt", "createdBy", "updatedBy")
       VALUES (gen_random_uuid(), $1, $2, $3, true, CURRENT_DATE, NOW(), NOW(), $1, $1)`,
      [profileId, departmentId, roleId],
    );

    // Keep used seat counter in sync when we create the first admin
    await client.query(
      `UPDATE master.tenants
       SET "usedUserSeats" = GREATEST("usedUserSeats", 1), "updatedAt" = NOW()
       WHERE slug = $1`,
      [tenant.slug],
    );

    this.logger.log(
      `[sync] created tenant admin user profileId=${profileId} authId=${authId}`,
    );
    return true;
  }

  private splitTenantName(name: string): {
    firstName: string;
    lastName: string;
  } {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
      return { firstName: 'Tenant', lastName: 'Admin' };
    }
    if (parts.length === 1) {
      return { firstName: parts[0], lastName: 'Admin' };
    }
    return {
      firstName: parts[0],
      lastName: parts.slice(1).join(' '),
    };
  }

  /**
   * Resolves connection parameters:
   * 1. Go for local first (test and use local client database on port 6080 / DATABASE_URL).
   * 2. Later resolve with AWS Secrets Manager secretArn if local is unavailable or when deployed in cloud.
   * 3. Fallback to local connection if remote secret resolution fails.
   */
  private async resolveDbConfig(opts: {
    secretArn?: string | null;
    awsRegion?: string | null;
    dbClusterIdentifier?: string | null;
  }): Promise<pg.ClientConfig> {
    const { secretArn, awsRegion, dbClusterIdentifier } = opts;

    const defaultLocalUrl =
      process.env.CLIENT_DATABASE_URL ||
      process.env.DATABASE_URL ||
      'postgresql://clm:clm@localhost:6080/clm';

    const isRunningInCloud = Boolean(
      process.env.AWS_EXECUTION_ENV || process.env.LAMBDA_TASK_ROOT,
    );

    // 1. Go for local first (unless in cloud or explicitly forced to remote)
    if (!isRunningInCloud && process.env.FORCE_REMOTE_DB_SYNC !== 'true') {
      const sanitizedLocalUrl = defaultLocalUrl.replace(/:[^:@]+@/, ':****@');
      this.logger.log(
        `[Local-First] Testing local client database connection: ${sanitizedLocalUrl}`,
      );

      const isLocalAvailable = await this.testConnection(defaultLocalUrl);
      if (isLocalAvailable) {
        this.logger.log(
          `[Local-First] Successfully reached local client database. Using local DB for sync.`,
        );
        return {
          connectionString: defaultLocalUrl,
          ssl: false,
          connectionTimeoutMillis: 10000,
        };
      }

      this.logger.warn(
        `[Local-First] Local client database (${sanitizedLocalUrl}) is not accessible. Proceeding to resolve with Secret ARN...`,
      );
    }

    // 2. Later resolve with AWS Secrets Manager secretArn
    if (secretArn && secretArn.startsWith('arn:aws:secretsmanager:')) {
      try {
        const region =
          awsRegion || process.env.AWS_REGION || 'ap-southeast-2';
        this.logger.log(
          `Resolving database credentials from AWS Secrets Manager (${secretArn}) in region ${region}...`,
        );
        const sm = new SecretsManagerClient({ region });
        const res = await sm.send(
          new GetSecretValueCommand({ SecretId: secretArn }),
        );

        if (res.SecretString) {
          const secret = JSON.parse(res.SecretString) as {
            host?: string;
            port?: number | string;
            dbname?: string;
            database?: string;
            username?: string;
            password?: string;
          };

          const host = secret.host || dbClusterIdentifier;
          if (host && secret.password) {
            const isLocal =
              host.includes('localhost') || host.includes('127.0.0.1');
            return {
              host,
              port: Number(secret.port) || 5432,
              database: secret.dbname || secret.database || 'clm',
              user: secret.username || 'clm',
              password: secret.password,
              ssl: isLocal ? false : { rejectUnauthorized: false },
              connectionTimeoutMillis: 10000,
            };
          }
        }
      } catch (smErr) {
        this.logger.warn(
          `Failed to fetch databaseSecretArn (${secretArn}) from AWS Secrets Manager. Falling back to default DB. Error: ${
            smErr instanceof Error ? smErr.message : String(smErr)
          }`,
        );
      }
    }

    // 3. Fallback to default local client database
    const sanitizedFallback = defaultLocalUrl.replace(/:[^:@]+@/, ':****@');
    this.logger.log(
      `Using fallback client database configuration: ${sanitizedFallback}`,
    );
    const isLocalFallback =
      defaultLocalUrl.includes('localhost') ||
      defaultLocalUrl.includes('127.0.0.1');

    return {
      connectionString: defaultLocalUrl,
      ssl: isLocalFallback ? false : { rejectUnauthorized: false },
      connectionTimeoutMillis: 10000,
    };
  }

  /**
   * Helper to perform a quick connectivity check (2s timeout) before committing to local DB.
   */
  private async testConnection(connectionString: string): Promise<boolean> {
    const testClient = new pg.Client({
      connectionString,
      connectionTimeoutMillis: 2000,
    });
    try {
      await testClient.connect();
      await testClient.query('SELECT 1');
      await testClient.end();
      return true;
    } catch {
      await testClient.end().catch(() => undefined);
      return false;
    }
  }
}
