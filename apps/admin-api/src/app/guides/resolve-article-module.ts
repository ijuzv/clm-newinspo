import type { AdminPrismaService } from '@clm/admin-database';
import { ApiError } from '../common/api-error.js';

export type ResolvedArticleModule = {
  moduleCode: string | null;
};

/** Draft may omit; Others = code others; real modules validated against master.modules by code. */
export async function resolveArticleModule(
  db: AdminPrismaService,
  input: { moduleCode?: string | null },
  opts: { require: boolean },
): Promise<ResolvedArticleModule> {
  const rawCode = input.moduleCode?.trim().toLowerCase() || null;

  if (!rawCode) {
    if (opts.require) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Each article needs a related module before publish.',
      );
    }
    return { moduleCode: null };
  }

  if (rawCode === 'others') {
    return { moduleCode: 'others' };
  }

  const row = await db.catalogModule.findFirst({
    where: { code: rawCode, isActive: true, isAddon: false },
    select: { code: true },
  });

  if (!row) {
    throw new ApiError('VALIDATION_ERROR', 'Related module was not found.');
  }
  return { moduleCode: row.code };
}
