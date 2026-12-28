import type { RecipientInput } from '../dto/emit-notification.dto.js';
import type { ResolvedRecipient } from '../dto/notification.dto.js';

export interface RecipientResolver {
  resolve(recipients: RecipientInput[]): Promise<ResolvedRecipient[]>;
}
