import type pg from 'pg';

/** Same marker as client `HOSTED_ESIGN_MARKER` — findHosted keys on this. */
export const HOSTED_ESIGN_MARKER = 'esign-hosted';

export type ConnectorTypeSync = {
  id: string;
  code: string;
  category: string;
  label: string;
  description: string | null;
  hasDefaultConfig: boolean;
  isActive: boolean;
  sortOrder: number;
};

/** Platform credential row — always written with isActive=false from admin. */
export type ConnectorSyncRow = {
  id: string;
  connectorTypeId: string;
  name: string;
  category: string;
  description: string | null;
  config: Record<string, unknown>;
  useHostedCredentials: boolean;
};

/**
 * Upsert connectorTypes.isActive from the toggle.
 * - Activate + hasDefaultConfig: upsert Connector with isActive=false + config.
 * - Activate + !hasDefaultConfig: no Connector write.
 * - Deactivate: connectorTypes false + all Connector rows for type inactive.
 */
export async function upsertConnectorSync(
  client: pg.Client,
  type: ConnectorTypeSync,
  connector: ConnectorSyncRow | null,
): Promise<void> {
  await client.query(
    `INSERT INTO public."connectorTypes" (
       id, code, category, label, description, "hasDefaultConfig",
       "isActive", "sortOrder", "createdAt", "updatedAt"
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
     ON CONFLICT (id) DO UPDATE SET
       code = EXCLUDED.code,
       category = EXCLUDED.category,
       label = EXCLUDED.label,
       description = EXCLUDED.description,
       "hasDefaultConfig" = EXCLUDED."hasDefaultConfig",
       "isActive" = EXCLUDED."isActive",
       "sortOrder" = EXCLUDED."sortOrder",
       "updatedAt" = NOW()`,
    [
      type.id,
      type.code,
      type.category,
      type.label,
      type.description,
      type.hasDefaultConfig,
      type.isActive,
      type.sortOrder,
    ],
  );

  await client.query(
    `UPDATE public."connectorTypes"
     SET "isActive" = FALSE, "updatedAt" = NOW()
     WHERE code = $1 AND id <> $2`,
    [type.code, type.id],
  );

  if (!type.isActive) {
    await client.query(
      `UPDATE public."Connector"
       SET "isActive" = FALSE, "isDefault" = FALSE, "updatedAt" = NOW()
       WHERE "connectorTypeId" = $1`,
      [type.id],
    );
    return;
  }

  // Activate: only seed inactive Connector when platform credentials apply.
  if (!type.hasDefaultConfig || !connector) {
    return;
  }

  await client.query(
    `INSERT INTO public."Connector" (
       id, name, category, "connectorTypeId", description, config,
       "isDefault", "isActive", "useHostedCredentials", "createdById",
       "createdAt", "updatedAt"
     ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, FALSE, FALSE, $7, $8, NOW(), NOW())
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name,
       category = EXCLUDED.category,
       "connectorTypeId" = EXCLUDED."connectorTypeId",
       description = EXCLUDED.description,
       config = EXCLUDED.config,
       "isDefault" = FALSE,
       "isActive" = FALSE,
       "useHostedCredentials" = EXCLUDED."useHostedCredentials",
       "createdById" = EXCLUDED."createdById",
       "updatedAt" = NOW()`,
    [
      connector.id,
      connector.name,
      connector.category,
      connector.connectorTypeId,
      connector.description,
      JSON.stringify(connector.config ?? {}),
      connector.useHostedCredentials,
      HOSTED_ESIGN_MARKER,
    ],
  );
}
