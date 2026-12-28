import { Injectable, NotFoundException } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { ClientsService } from '../clients/clients.service.js';

@Injectable()
export class StacksService {
  constructor(
    private readonly db: AdminPrismaService,
    private readonly clients: ClientsService,
  ) {}

  findAll(clientSlug?: string) {
    return this.db.clientStack.findMany({
      where: clientSlug ? { client: { slug: clientSlug } } : undefined,
      include: { client: true, application: true },
      orderBy: { stackName: 'asc' },
    });
  }

  async create(data: {
    clientSlug: string;
    applicationSlug: string;
    stage: string;
    stackName: string;
    apiUrl?: string;
    webUrl?: string;
    region?: string;
    status?: string;
  }) {
    const client = await this.clients.findBySlugOrThrow(data.clientSlug);
    const application = await this.db.application.findUnique({
      where: { slug: data.applicationSlug },
    });
    if (!application) {
      throw new NotFoundException(
        `Application ${data.applicationSlug} not found`,
      );
    }
    return this.db.clientStack.create({
      data: {
        clientId: client.id,
        applicationId: application.id,
        stage: data.stage,
        stackName: data.stackName,
        apiUrl: data.apiUrl,
        webUrl: data.webUrl,
        region: data.region,
        status: data.status,
      },
      include: { client: true, application: true },
    });
  }

  async update(
    id: string,
    data: Partial<{
      stackName: string;
      apiUrl: string;
      webUrl: string;
      region: string;
      status: string;
    }>,
  ) {
    return this.db.clientStack.update({
      where: { id },
      data,
      include: { client: true, application: true },
    });
  }

  remove(id: string) {
    return this.db.clientStack.delete({ where: { id } });
  }
}
