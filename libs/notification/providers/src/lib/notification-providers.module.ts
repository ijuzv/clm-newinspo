import {
  DynamicModule,
  Module,
  type Provider,
  type Type,
} from '@nestjs/common';
import {
  EMAIL_PROVIDER,
  IN_APP_PROVIDER,
  PUSH_PROVIDER,
  SLACK_PROVIDER,
  SMS_PROVIDER,
} from './provider.tokens.js';
import { ConsoleEmailProvider } from './email/console-email.provider.js';
import { ConsoleSmsProvider } from './sms/console-sms.provider.js';
import { NoOpPushProvider } from './push/no-op-push.provider.js';
import { NoOpInAppProvider } from './in-app/no-op-in-app.provider.js';
import { ConsoleSlackProvider } from './slack/console-slack.provider.js';

export interface ProviderBinding {
  useClass: Type<unknown>;
}

export interface NotificationProvidersModuleOptions {
  email?: ProviderBinding;
  sms?: ProviderBinding;
  push?: ProviderBinding;
  inApp?: ProviderBinding;
  slack?: ProviderBinding;
}

@Module({})
export class NotificationProvidersModule {
  static forRoot(
    options: NotificationProvidersModuleOptions = {},
  ): DynamicModule {
    const email = options.email?.useClass ?? ConsoleEmailProvider;
    const sms = options.sms?.useClass ?? ConsoleSmsProvider;
    const push = options.push?.useClass ?? NoOpPushProvider;
    const inApp = options.inApp?.useClass ?? NoOpInAppProvider;
    const slack = options.slack?.useClass ?? ConsoleSlackProvider;

    const providers: Provider[] = [
      { provide: EMAIL_PROVIDER, useClass: email },
      { provide: SMS_PROVIDER, useClass: sms },
      { provide: PUSH_PROVIDER, useClass: push },
      { provide: IN_APP_PROVIDER, useClass: inApp },
      { provide: SLACK_PROVIDER, useClass: slack },
    ];

    return {
      module: NotificationProvidersModule,
      global: true,
      providers,
      exports: providers,
    };
  }
}
