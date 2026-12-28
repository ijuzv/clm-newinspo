import { Injectable } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';

@Injectable()
export class AdminCatalogService {
  constructor(private readonly db: AdminPrismaService) {}

  /** Product catalog: features → modules (including isAddon rows). */
  listFeatureCatalog() {
    return this.db.catalogFeature
      .findMany({
        where: { isActive: true },
        orderBy: [{ order: 'asc' }, { featureName: 'asc' }],
        include: {
          modules: {
            where: { isActive: true },
            orderBy: [{ order: 'asc' }, { name: 'asc' }],
          },
        },
      })
      .then((rows) =>
        rows.map((f) => ({
          id: f.id,
          code: f.featureCode,
          name: f.featureName,
          description: f.description,
          order: f.order,
          modules: f.modules.map((m) => ({
            id: m.id,
            code: m.code,
            name: m.name,
            description: m.description,
            order: m.order,
            isAddon: m.isAddon,
            parentModuleId: m.parentModuleId,
            featureId: m.featureId,
          })),
        })),
      );
  }

  /** @deprecated Prefer listFeatureCatalog — kept for older clients. */
  listFeatures() {
    return this.listFeatureCatalog().then((rows) =>
      rows.map(({ id, code, name, description }) => ({
        id,
        code,
        name,
        description,
      })),
    );
  }

  listRegions() {
    return this.db.region
      .findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
      })
      .then((rows) =>
        rows.map((r) => ({
          id: r.id,
          code: r.code,
          name: r.name,
        })),
      );
  }
}
