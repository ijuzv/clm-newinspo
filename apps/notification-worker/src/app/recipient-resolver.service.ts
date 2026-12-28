import { Injectable, Logger } from '@nestjs/common';
import {
  type RecipientInput,
  type ResolvedRecipient,
  RecipientType,
  type IRecipientStrategy,
} from '@clm/notification-core';

@Injectable()
export class RecipientResolverService {
  private readonly logger = new Logger(RecipientResolverService.name);
  private readonly strategies = new Map<string, IRecipientStrategy>();

  /**
   * Registers a custom recipient expansion strategy (e.g. for roles, groups, departments, or custom targets).
   */
  registerStrategy(strategy: IRecipientStrategy): void {
    this.strategies.set(strategy.type.toLowerCase(), strategy);
    this.logger.log(`Registered custom recipient strategy for type: [${strategy.type}]`);
  }

  async resolve(recipients: RecipientInput[]): Promise<ResolvedRecipient[]> {
    const resolved: ResolvedRecipient[] = [];
    const seen = new Set<string>();

    for (const recipient of recipients) {
      const items = await this.resolveOne(recipient);
      for (const item of items) {
        const key = item.userId ?? item.email ?? item.phone ?? item.pushToken ?? '';
        if (!key || seen.has(key)) continue;
        seen.add(key);
        resolved.push(item);
      }
    }

    return resolved;
  }

  private async resolveOne(recipient: RecipientInput): Promise<ResolvedRecipient[]> {
    const typeKey = String(recipient.type).toLowerCase();

    // Check if custom expansion strategy is registered
    const customStrategy = this.strategies.get(typeKey);
    if (customStrategy) {
      try {
        return await customStrategy.expand(recipient.ref);
      } catch (err) {
        this.logger.warn(`Custom expansion strategy for [${typeKey}:${recipient.ref}] failed: ${(err as Error).message}`);
      }
    }

    // Default domain-agnostic fallback rules
    switch (recipient.type) {
      case RecipientType.EMAIL:
        return [{ email: recipient.ref }];
      case RecipientType.USER:
        return [{ userId: recipient.ref }];
      case RecipientType.ROLE:
        return [{ userId: `role:${recipient.ref}` }];
      case RecipientType.GROUP:
        return [{ userId: `group:${recipient.ref}` }];
      default:
        return [{ userId: recipient.ref }];
    }
  }
}
