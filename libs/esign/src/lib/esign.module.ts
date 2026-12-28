import { DynamicModule, Module, type Provider } from '@nestjs/common';
import { NotificationTenantModule } from '@clm/notification-tenant';
import { PrismaService } from '@clm/client-database';
import { EsignController } from './esign.controller.js';
import { EsignNestService } from './esign.nest.service.js';

export type EsignModuleOptions = {
  notificationPort?: Provider;
  signedPdfArchivePort?: Provider;
  pdfSourcePort: Provider;
};

@Module({})
export class EsignModule {
  static register(options: EsignModuleOptions): DynamicModule {
    const providers: Provider[] = [
      EsignNestService,
      PrismaService,
      options.pdfSourcePort,
    ];
    if (options.notificationPort) {
      providers.push(options.notificationPort);
    }
    if (options.signedPdfArchivePort) {
      providers.push(options.signedPdfArchivePort);
    }

    return {
      module: EsignModule,
      imports: [NotificationTenantModule],
      controllers: [EsignController],
      providers,
      exports: [EsignNestService],
    };
  }
}

/** @deprecated Use EsignModule */
export const DocusealModule = EsignModule;
