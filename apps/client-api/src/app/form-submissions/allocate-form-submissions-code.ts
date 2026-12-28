import type { Prisma } from '@clm/client-database';
import { allocateModuleCode } from '../configurations/configurations.service.js';

/**
 * Next form-submission code from modulePrefixSettings (`formsubmissions` / FSB).
 * Call only on submit (not draft / refer-back).
 */
export async function allocateFormSubmissionsCode(
  tx: Prisma.TransactionClient,
): Promise<string> {
  return allocateModuleCode(tx, 'formsubmissions');
}
