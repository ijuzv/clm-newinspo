import { Injectable, NotFoundException } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { ClientsService } from '../clients/clients.service.js';

@Injectable()
export class FeatureFlagsService {
  constructor(
    private readonly db: AdminPrismaService,
    private readonly clients: ClientsService,
  ) {}

  private async resolveIds(clientSlug: string, applicationSlug: string) {
    const client = await this.clients.findBySlugOrThrow(clientSlug);
    const application = await this.db.application.findUnique({
      where: { slug: applicationSlug },
    });
    if (!application) {
      throw new NotFoundException(`Application ${applicationSlug} not found`);
    }
    return { clientId: client.id, applicationId: application.id };
  }

  async findAll(clientSlug: string, applicationSlug: string) {
    const { clientId, applicationId } = await this.resolveIds(
      clientSlug,
      applicationSlug,
    );
    return this.db.featureFlag.findMany({
      where: { clientId, applicationId },
      orderBy: { key: 'asc' },
    });
  }

  async upsert(
    clientSlug: string,
    applicationSlug: string,
    key: string,
    value: unknown,
    enabled = true,
  ) {
    const { clientId, applicationId } = await this.resolveIds(
      clientSlug,
      applicationSlug,
    );
    return this.db.featureFlag.upsert({
      where: {
        clientId_applicationId_key: { clientId, applicationId, key },
      },
      create: { clientId, applicationId, key, value: value as object, enabled },
      update: { value: value as object, enabled },
    });
  }

  async remove(clientSlug: string, applicationSlug: string, key: string) {
    const { clientId, applicationId } = await this.resolveIds(
      clientSlug,
      applicationSlug,
    );
    return this.db.featureFlag.delete({
      where: {
        clientId_applicationId_key: { clientId, applicationId, key },
      },
    });
  }
}
