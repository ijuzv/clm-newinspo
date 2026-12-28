import { Injectable } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';

@Injectable()
export class TestAdminService {
  constructor(private readonly db: AdminPrismaService) {}

  findAll() {
    return this.db.testAdmin.findMany({ orderBy: { createdAt: 'desc' } });
  }
}
