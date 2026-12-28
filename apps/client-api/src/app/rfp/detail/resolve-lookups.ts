import type { PrismaService } from '@clm/client-database';
import { ENTITY_LOOKUP_TYPES } from '../../form-submissions/form-submissions.value.mapper.js';

/** Lookup fieldId → display name; only queries tables for types present. */
export async function resolveRfpLookupNames(
  db: PrismaService,
  fields: Array<{ id: string; type: string | null }>,
  responses: Array<{
    fieldId: string;
    lookupOptionRef?: string | null;
    valueText: string | null;
  }>,
): Promise<Map<string, string>> {
  const fieldById = new Map(fields.map((f) => [f.id, f]));
  const byType = new Map<string, string[]>();

  for (const row of responses) {
    const ref = row.lookupOptionRef?.trim();
    if (!ref) continue;
    const type = fieldById.get(row.fieldId)?.type ?? '';
    if (!ENTITY_LOOKUP_TYPES.has(type)) continue;
    const list = byType.get(type) ?? [];
    list.push(ref);
    byType.set(type, list);
  }

  if (byType.size === 0) return new Map();

  const nameById = new Map<string, string>();

  const departmentIds = byType.get('department');
  if (departmentIds?.length) {
    const rows = await db.department.findMany({
      where: { id: { in: [...new Set(departmentIds)] } },
      select: { id: true, name: true },
    });
    for (const r of rows) nameById.set(r.id, r.name);
  }

  const roleIds = byType.get('role');
  if (roleIds?.length) {
    const rows = await db.role.findMany({
      where: { id: { in: [...new Set(roleIds)] } },
      select: { id: true, name: true },
    });
    for (const r of rows) nameById.set(r.id, r.name);
  }

  const userIds = byType.get('user');
  if (userIds?.length) {
    const rows = await db.userProfile.findMany({
      where: { id: { in: [...new Set(userIds)] } },
      select: { id: true, firstName: true, lastName: true },
    });
    for (const r of rows) {
      nameById.set(r.id, `${r.firstName} ${r.lastName}`.trim());
    }
  }

  const vendorIds = byType.get('vendor');
  if (vendorIds?.length) {
    const rows = await db.organisations.findMany({
      where: { id: { in: [...new Set(vendorIds)] } },
      select: { id: true, organisationName: true },
    });
    for (const r of rows) nameById.set(r.id, r.organisationName);
  }

  const out = new Map<string, string>();
  for (const row of responses) {
    const id = row.lookupOptionRef?.trim();
    if (!id) continue;
    const type = fieldById.get(row.fieldId)?.type ?? '';
    if (!ENTITY_LOOKUP_TYPES.has(type)) continue;
    const fallback = row.valueText?.trim() ?? '';
    const name = nameById.get(id)?.trim() || fallback;
    if (name) out.set(row.fieldId, name);
  }
  return out;
}
