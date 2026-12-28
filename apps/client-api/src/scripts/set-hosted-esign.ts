/**
 * Seed or update the hosted e-sign keys in this client's DB: one e-sign connector row per
 * vendor (createdById = 'esign-hosted'), created inactive; "Use SST credentials" activates it.
 * Existing row: merges only the keys in the file. Keys are live-tested before saving.
 * Run (repo root; tsconfig.seed.json must enable experimentalDecorators for apps/** and libs/**):
 *   DATABASE_URL=... npx tsx --tsconfig tsconfig.seed.json apps/client-api/src/scripts/set-hosted-esign.ts <docusign|docuseal> <keys.json>
 */
import { readFileSync } from 'node:fs';
import { PrismaService } from '@clm/client-database';
import { ConnectorRepository } from '@clm/notification-tenant';
import { asEsignProvider, setHostedEsignCredentials } from '@clm/esign';

async function main(): Promise<void> {
  const [providerArg, file] = process.argv.slice(2);
  if (!providerArg || !file) {
    console.error('Usage: set-hosted-esign.ts <docusign|docuseal> <keys.json>');
    process.exit(1);
  }
  const provider = asEsignProvider(providerArg);
  const keys = JSON.parse(readFileSync(file, 'utf8')) as unknown;
  if (!keys || typeof keys !== 'object' || Array.isArray(keys)) {
    throw new Error(`${file} must contain a JSON object`);
  }

  const db = new PrismaService();
  try {
    const row = await setHostedEsignCredentials(
      new ConnectorRepository(db),
      provider,
      keys as Record<string, unknown>,
    );
    console.log(`saved hosted ${provider} credentials (connector id ${row.id})`);
    console.log(`webhook path: /api/esign/webhooks/${provider}/${row.id}`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
