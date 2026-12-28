import { Injectable, NotFoundException } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { PrismaService } from '@clm/client-database';
import { tryPresignedDownloadUrl } from '../common/s3-presign.helper.js';
import {
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SECONDARY_COLOR,
  resolveBrandColor,
} from '../configurations/brand-colors.js';

@Injectable()
export class ConfigService {
  constructor(
    private readonly adminDb: AdminPrismaService,
    private readonly db: PrismaService,
  ) {}

  async getClientConfig() {
    const clientSlug = process.env.CLIENT_SLUG ?? 'dev';
    const client = await this.adminDb.client.findUnique({
      where: { slug: clientSlug },
    });
    if (!client) {
      throw new NotFoundException(`Client ${clientSlug} not found`);
    }
    const application = await this.adminDb.application.findUnique({
      where: { slug: 'web' },
    });
    if (!application) {
      throw new NotFoundException('Application web not found');
    }
    const [featureFlags, metadata, branding] = await Promise.all([
      this.adminDb.featureFlag.findMany({
        where: {
          clientId: client.id,
          applicationId: application.id,
          enabled: true,
        },
      }),
      this.adminDb.metadata.findMany({
        where: { clientId: client.id, applicationId: application.id },
      }),
      this.getPublicBranding(),
    ]);
    return {
      client: client.slug,
      featureFlags: Object.fromEntries(
        featureFlags.map((f) => [f.key, f.value]),
      ),
      metadata: Object.fromEntries(metadata.map((m) => [m.key, m.value])),
      branding,
    };
  }

  /** Tenant is this deployment's CLIENT_SLUG + tenant database. Branding only. */
  private async getPublicBranding() {
    try {
      const platform = await this.db.platformSettings.findFirst({
        where: { isActive: true },
        orderBy: { updatedAt: 'desc' },
        select: {
          websiteTitle: true,
          logoId: true,
          darkLogoId: true,
          primaryColor: true,
          secondaryColor: true,
        },
      });
      const [logoPreviewUrl, darkLogoPreviewUrl] = await Promise.all([
        this.previewLogoUrl(platform?.logoId),
        this.previewLogoUrl(platform?.darkLogoId),
      ]);
      return {
        websiteTitle: platform?.websiteTitle?.trim() || null,
        logoPreviewUrl,
        darkLogoPreviewUrl,
        primaryColor: resolveBrandColor(
          platform?.primaryColor,
          DEFAULT_PRIMARY_COLOR,
        ),
        secondaryColor: resolveBrandColor(
          platform?.secondaryColor,
          DEFAULT_SECONDARY_COLOR,
        ),
      };
    } catch {
      return {
        websiteTitle: null,
        logoPreviewUrl: null,
        darkLogoPreviewUrl: null,
        primaryColor: DEFAULT_PRIMARY_COLOR,
        secondaryColor: DEFAULT_SECONDARY_COLOR,
      };
    }
  }

  private async previewLogoUrl(
    logoId: string | null | undefined,
  ): Promise<string | null> {
    if (!logoId) return null;
    const att = await this.db.fileAttachments.findFirst({
      where: { id: logoId, isActive: true },
      select: { fileKey: true },
    });
    return tryPresignedDownloadUrl(att?.fileKey);
  }
}
