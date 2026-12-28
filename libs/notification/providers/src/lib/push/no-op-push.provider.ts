import type { ProviderResult, PushMessage, PushProvider } from '@clm/notification-core';

export class NoOpPushProvider implements PushProvider {
  async send(_message: PushMessage): Promise<ProviderResult> {
    return { success: true, externalId: 'push-noop' };
  }
}
