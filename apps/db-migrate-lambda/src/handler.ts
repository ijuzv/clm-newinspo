import type { CloudFormationCustomResourceEvent, Context } from 'aws-lambda';
import { runMigrations } from './migrate';

export async function handler(
  event: CloudFormationCustomResourceEvent,
  _context: Context,
) {
  console.log(JSON.stringify(event));

  const plane = event.ResourceProperties?.plane ?? process.env.MIGRATION_PLANE;
  const physicalResourceId =
    ('PhysicalResourceId' in event && event.PhysicalResourceId) ||
    `db-migrate-${plane ?? 'unknown'}`;

  if (event.RequestType === 'Delete') {
    return { PhysicalResourceId: physicalResourceId };
  }

  await runMigrations();

  return {
    PhysicalResourceId: physicalResourceId,
    Data: { status: 'migrated' },
  };
}
