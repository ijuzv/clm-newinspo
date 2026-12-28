import { Module, type DynamicModule } from '@nestjs/common';
import { TemplateService } from './template.service.js';
import { TemplateResolverService } from './template-resolver.service.js';
import {
  registerAdminTemplates,
  registerTenantTemplates,
} from './catalogs/index.js';

export type TemplateCatalog = 'admin' | 'tenant' | 'all';

@Module({})
export class NotificationTemplatesModule {
  static forRoot(catalog: TemplateCatalog = 'all'): DynamicModule {
    if (catalog === 'admin' || catalog === 'all') {
      registerAdminTemplates();
    }
    if (catalog === 'tenant' || catalog === 'all') {
      registerTenantTemplates();
    }

    return {
      module: NotificationTemplatesModule,
      providers: [TemplateService, TemplateResolverService],
      exports: [TemplateService, TemplateResolverService],
    };
  }
}
