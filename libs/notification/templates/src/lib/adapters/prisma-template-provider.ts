import type {
  ITemplateProvider,
  GenericTemplateRecord,
  GenericBrandingConfig,
} from '../template-resolver.service.js';

/**
 * Dual-Engine Prisma Template Provider Adapter.
 * Bridges legacy DB tables (notificationTemplates + notificationTemplateTypes)
 * with V2 DB tables (notification_events + tenant_branding) seamlessly.
 */
export class PrismaTemplateProviderAdapter implements ITemplateProvider {
  constructor(private readonly prisma: any) {}

  async getTemplate(eventCode: string): Promise<GenericTemplateRecord | null> {
    if (!this.prisma) return null;

    // 1. Check active Tenant Custom Override (isDefault = false)
    const customOverride = await this.prisma.notificationTemplates.findFirst({
      where: {
        eventCode,
        isDefault: false,
        isActive: true,
      },
    });

    if (customOverride) {
      return {
        eventCode,
        subject: customOverride.subject,
        body: customOverride.message,
        actionLabel: customOverride.actionLabel,
        actionUrlPattern: customOverride.actionUrlPattern,
        isDefault: false,
      };
    }

    // 2. Check active System Default by eventCode
    const systemDefaultByCode = await this.prisma.notificationTemplates.findFirst({
      where: {
        eventCode,
        isDefault: true,
        isActive: true,
      },
    });

    if (systemDefaultByCode) {
      return {
        eventCode,
        subject: systemDefaultByCode.subject,
        body: systemDefaultByCode.message,
        actionLabel: systemDefaultByCode.actionLabel,
        actionUrlPattern: systemDefaultByCode.actionUrlPattern,
        isDefault: true,
      };
    }

    // 3. Check Legacy notificationTemplateTypes relation
    const legacyType = await this.prisma.notificationTemplateTypes.findFirst({
      where: {
        code: eventCode,
        isActive: true,
      },
      include: {
        notificationTemplates: true,
      },
    });

    if (legacyType?.notificationTemplates && legacyType.notificationTemplates.isActive) {
      const legacyTmpl = legacyType.notificationTemplates;
      return {
        eventCode,
        subject: legacyTmpl.subject,
        body: legacyTmpl.message,
        actionLabel: legacyTmpl.actionLabel,
        actionUrlPattern: legacyTmpl.actionUrlPattern,
        isDefault: legacyTmpl.isDefault,
      };
    }

    return null;
  }

  async getBranding(): Promise<GenericBrandingConfig | null> {
    if (!this.prisma?.tenantBranding) return null;
    try {
      const b = await this.prisma.tenantBranding.findFirst();
      if (!b) return null;
      return {
        logoUrl: b.logoUrl,
        primaryColor: b.primaryColor,
        companyName: b.companyName,
        headerHtml: b.headerHtml,
        footerHtml: b.footerHtml,
      };
    } catch {
      return null;
    }
  }
}
