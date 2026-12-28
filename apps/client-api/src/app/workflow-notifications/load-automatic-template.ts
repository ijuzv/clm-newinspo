import type { PrismaService } from '@clm/client-database';
import { interpolate } from '@clm/notification-templates';

export type LoadedAutomaticTemplate = {
  subject: string;
  body: string;
  templateId: string;
  typeCode: string;
};

/**
 * Loads the active automatic notification template for a workflow event type.
 * Prefers `isDefault`, then newest `updatedAt`. Returns null if type or template missing.
 */
export async function loadAutomaticNotificationTemplate(
  db: PrismaService,
  typeCode: string,
): Promise<LoadedAutomaticTemplate | null> {
  const typeRow = await db.notificationTemplateTypes.findFirst({
    where: { code: typeCode, isActive: true },
    select: { id: true, code: true },
  });
  if (!typeRow) return null;

  const template = await db.notificationTemplates.findFirst({
    where: {
      templateTypeId: typeRow.id,
      isActive: true,
      triggerType: 'automatic',
    },
    orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
    select: { id: true, subject: true, message: true },
  });
  if (!template) return null;

  return {
    templateId: template.id,
    subject: template.subject,
    body: template.message,
    typeCode: typeRow.code,
  };
}

/** Applies {{contract_id}}-style placeholders from notification builder keywords. */
export function renderNotificationTemplate(
  template: LoadedAutomaticTemplate,
  context: Record<string, unknown>,
): { subject: string; body: string } {
  return {
    subject: interpolate(template.subject, context),
    body: interpolate(template.body, context),
  };
}
