import type { InAppPayload, InAppProvider, ProviderResult } from '@clm/notification-core';
import { logNotification } from '@clm/notification-core';

export class NoOpInAppProvider implements InAppProvider {
  async deliver(payload: InAppPayload): Promise<ProviderResult> {
    logNotification('info', 'InApp delivery recorded', {
      notificationId: payload.notificationId,
      channel: 'in_app',
    });
    return { success: true, externalId: payload.notificationId };
  }
}
