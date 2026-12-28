import type { ChannelDeliveryJob } from '../dto/notification.dto.js';
import type { NotificationChannelType } from '../types/enums.js';
import type { ProviderResult } from './providers.js';

export interface NotificationChannel {
  readonly channel: NotificationChannelType;
  deliver(job: ChannelDeliveryJob): Promise<ProviderResult>;
}
