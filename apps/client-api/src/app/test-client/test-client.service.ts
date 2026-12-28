import { Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';

@Injectable()
export class TestClientService {
  constructor(private readonly db: PrismaService) {}

  findAll() {
    return this.db.testClient.findMany({ orderBy: { createdAt: 'desc' } });
  }
}
