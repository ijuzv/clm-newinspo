import type { ResolvedRecipient } from '../dto/notification.dto.js';

/**
 * Domain-Agnostic Recipient Expansion Strategy.
 * Allows microservices to register custom expansion logic for roles, groups, departments,
 * or custom domain targets without coupling the notification subsystem to any database schema.
 */
export interface IRecipientStrategy {
  /** The recipient type code this strategy handles (e.g. 'role', 'group', 'department', 'user', 'email') */
  readonly type: string;

  /**
   * Expands a recipient reference (e.g. ref = "LEGAL_APPROVER") into concrete target channels.
   */
  expand(ref: string, metadata?: Record<string, unknown>): Promise<ResolvedRecipient[]>;
}
