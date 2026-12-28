import { Injectable, Logger } from '@nestjs/common';

export interface PushDefaultTemplateOptions {
  /** Target tenant database name (e.g. "tenant_acme_db") */
  dbName: string;
  /** Optional DB connection host override */
  dbHost?: string;
  /** Event code (e.g. "contract.submitted", "workflow.assigned") */
  eventCode: string;
  /** System default template payload */
  template: {
    name: string;
    subject: string;
    body: string;
    actionLabel?: string;
    actionUrlPattern?: string;
  };
  /** Whether to overwrite existing system defaults (isDefault = true). Default: true */
  forceOverwriteDefaults?: boolean;
}

export interface PushTemplateResult {
  success: boolean;
  tenantDb: string;
  eventCode: string;
  templateId: string;
  actionTaken: 'created' | 'updated' | 'skipped';
}

@Injectable()
export class SuperAdminTemplateSyncService {
  private readonly logger = new Logger(SuperAdminTemplateSyncService.name);

  /**
   * Pushes or updates a default system template in a specific client tenant database.
   * Modifies/creates `isDefault = true` rows only, preserving tenant custom overrides (`isDefault = false`).
   */
  async pushDefaultTemplateToTenant(
    prismaClient: any,
    options: PushDefaultTemplateOptions,
  ): Promise<PushTemplateResult> {
    const { dbName, eventCode, template, forceOverwriteDefaults = true } = options;

    this.logger.log(`SuperAdmin pushing default template [${eventCode}] to tenant DB: ${dbName}`);

    return await prismaClient.$transaction(async (tx: any) => {
      // 1. Ensure notificationTemplateTypes code row exists
      let typeRow = await tx.notificationTemplateTypes.findUnique({
        where: { code: eventCode },
      });

      if (!typeRow) {
        typeRow = await tx.notificationTemplateTypes.create({
          data: {
            name: template.name,
            code: eventCode,
            description: `System template for ${eventCode}`,
          },
        });
      }

      // 2. Query existing system default template (isDefault = true)
      const existingDefault = await tx.notificationTemplates.findFirst({
        where: {
          templateTypeId: typeRow.id,
          isDefault: true,
        },
      });

      if (existingDefault) {
        if (!forceOverwriteDefaults) {
          return {
            success: true,
            tenantDb: dbName,
            eventCode,
            templateId: existingDefault.id,
            actionTaken: 'skipped',
          };
        }

        const updated = await tx.notificationTemplates.update({
          where: { id: existingDefault.id },
          data: {
            name: template.name,
            subject: template.subject,
            message: template.body,
            actionLabel: template.actionLabel ?? null,
            actionUrlPattern: template.actionUrlPattern ?? null,
            eventCode,
            isActive: true,
            updatedAt: new Date(),
          },
        });

        return {
          success: true,
          tenantDb: dbName,
          eventCode,
          templateId: updated.id,
          actionTaken: 'updated',
        };
      }

      // 3. Create new System Default template record
      const created = await tx.notificationTemplates.create({
        data: {
          name: template.name,
          templateTypeId: typeRow.id,
          subject: template.subject,
          message: template.body,
          actionLabel: template.actionLabel ?? null,
          actionUrlPattern: template.actionUrlPattern ?? null,
          eventCode,
          isDefault: true,
          isActive: true,
        },
      });

      return {
        success: true,
        tenantDb: dbName,
        eventCode,
        templateId: created.id,
        actionTaken: 'created',
      };
    });
  }
}
