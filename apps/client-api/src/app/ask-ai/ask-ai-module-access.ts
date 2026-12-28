/**
 * Module access copy for Ask AI. SQL may RAISE "permission denied"; Nest maps that
 * to the same sentence shape as the vendor page gate.
 */

import { ForbiddenException } from '@nestjs/common';

export type AskAiAccessModule = 'rfp' | 'proposal' | 'contract' | 'vendor';

const PAGE_NAME: Record<AskAiAccessModule, string> = {
  rfp: 'RFP',
  proposal: 'Proposals',
  contract: 'Contracts',
  vendor: 'Vendor Management',
};

export function askAiModuleAccessDenied(module: AskAiAccessModule): string {
  return `This request is answered on the ${PAGE_NAME[module]} page. You do not have access to that page.`;
}

export const VENDOR_ASK_AI_ACCESS_DENIED = askAiModuleAccessDenied('vendor');

export const ASK_AI_ACCESS_NOTE =
  'Note: All of this information is based on your access.';

export function isAskAiSqlPermissionDenied(message: string): boolean {
  return /permission denied/i.test(message);
}

/** Map SQL permission denied → ForbiddenException with the module deny sentence. */
export function throwIfAskAiSqlPermissionDenied(
  err: unknown,
  module: AskAiAccessModule,
): void {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (isAskAiSqlPermissionDenied(msg)) {
    throw new ForbiddenException(askAiModuleAccessDenied(module));
  }
}

/** Tool-facing prose when the list service denied module access. */
export function askAiAccessDeniedProse(err: unknown): string | null {
  if (!(err instanceof ForbiddenException)) return null;
  const body = err.getResponse();
  const msg =
    typeof body === 'string'
      ? body
      : body && typeof body === 'object' && 'message' in body
        ? (body as { message?: string | string[] }).message
        : undefined;
  const text = Array.isArray(msg) ? msg[0] : msg;
  if (typeof text === 'string' && /do not have access to that page/i.test(text)) {
    return text;
  }
  return null;
}

export function isAskAiAccessDeniedText(text: string): boolean {
  return /do not have access to that page/i.test(text);
}
