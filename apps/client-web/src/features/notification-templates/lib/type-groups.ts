import type {
  NotificationTemplateModuleGroup,
  NotificationTemplateTypePair,
} from '../api/types.js';

export function flattenTypeGroups(
  groups: NotificationTemplateModuleGroup[] | undefined,
): NotificationTemplateTypePair[] {
  return assignedModuleGroups(groups).flatMap((g) => g.types);
}

/** Real modules only — skip empty ids (legacy "Unassigned" collision with All). */
export function assignedModuleGroups(
  groups: NotificationTemplateModuleGroup[] | undefined,
): NotificationTemplateModuleGroup[] {
  return (groups ?? []).filter((g) => Boolean(g.module.id?.trim()));
}

export function moduleOptionsFromGroups(
  groups: NotificationTemplateModuleGroup[] | undefined,
): { id: string; label: string }[] {
  return assignedModuleGroups(groups).map((g) => ({
    id: g.module.id,
    label: g.module.name,
  }));
}

export function typesForModule(
  groups: NotificationTemplateModuleGroup[] | undefined,
  moduleId: string,
): NotificationTemplateTypePair[] {
  if (!moduleId) return [];
  return (
    assignedModuleGroups(groups).find((g) => g.module.id === moduleId)?.types ??
    []
  );
}

export function moduleForType(
  groups: NotificationTemplateModuleGroup[] | undefined,
  typeId: string,
): string {
  if (!typeId) return '';
  for (const g of assignedModuleGroups(groups)) {
    if (g.types.some((t) => t.id === typeId)) return g.module.id;
  }
  return '';
}
