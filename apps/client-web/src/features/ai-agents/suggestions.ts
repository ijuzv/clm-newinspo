import { PERMISSIONS, type PermissionCode } from '../../lib/permissions/constants.js';
import { CONTRACT_REPOSITORY_ROUTE_PERMISSIONS } from '../../lib/permissions/permission-registry.js';

export type AiAgentQuestion = {
  id: string;
  /** Shown when the user has any of these. An empty list is shown to every Ask AI user (SQL scopes the rows). */
  permissions: readonly PermissionCode[];
  /** i18n key under aiAgents:agents.* */
  nameKey: string;
  descriptionKey: string;
  promptKey: string;
};

export type AiAgentsPlacement = 'dock' | 'float';

function question(
  id: string,
  key: string,
  permissions: readonly PermissionCode[],
): AiAgentQuestion {
  return {
    id,
    permissions,
    nameKey: `agents.${key}.name`,
    descriptionKey: `agents.${key}.description`,
    promptKey: `agents.${key}.prompt`,
  };
}

/**
 * Suggested Ask AI cards, in display order: proposal → RFP → lifecycle → repository → vendor.
 * Prompts are sent as-is and answered by live tools. Personal ("my …") prompts work for every role.
 */
export const AI_AGENT_QUESTIONS: readonly AiAgentQuestion[] = [
  question('proposals-awaiting-me', 'proposalsAwaitingMe', [
    PERMISSIONS.VIEW_PROPOSALS_PAGE,
  ]),
  question('proposals-awarded', 'proposalsAwarded', [
    PERMISSIONS.VIEW_PROPOSALS_PAGE,
  ]),
  question('rfps-awaiting-me', 'rfpsAwaitingMe', []),
  question('contracts-awaiting-me', 'contractsAwaitingMe', [
    PERMISSIONS.VIEW_CONTRACT_APPROVE_LIST_TAB,
  ]),
  question('renewal-risk', 'renewalRisk', CONTRACT_REPOSITORY_ROUTE_PERMISSIONS),
  question('vendor-summary', 'vendorSummary', [PERMISSIONS.VIEW_VENDOR_PAGE]),
];

export function filterAiAgentQuestions(opts: {
  canAny: (codes: readonly (PermissionCode | string)[]) => boolean;
}): AiAgentQuestion[] {
  return AI_AGENT_QUESTIONS.filter(
    (q) => q.permissions.length === 0 || opts.canAny(q.permissions),
  );
}

export const AI_AGENTS_WIDTH_KEY = 'clm-ai-agents-panel-width';
export const AI_AGENTS_PLACEMENT_KEY = 'clm-ai-agents-placement-v2';
export const AI_AGENTS_RETURN_KEY = 'clm-ai-agents-return';
export const AI_AGENTS_REOPEN_KEY = 'clm-ai-agents-reopen';
export const AI_AGENTS_DEFAULT_WIDTH = 410;
export const AI_AGENTS_MIN_WIDTH = 320;
export const AI_AGENTS_MAX_WIDTH = 560;
export const AI_AGENTS_DEFAULT_PLACEMENT: AiAgentsPlacement = 'float';

export function clampAiAgentsWidth(width: number): number {
  return Math.min(
    AI_AGENTS_MAX_WIDTH,
    Math.max(AI_AGENTS_MIN_WIDTH, Math.round(width)),
  );
}

export function parseAiAgentsPlacement(value: string | null): AiAgentsPlacement {
  // Default float (ahead of page). Only explicit "dock" switches beside-page.
  if (value === 'dock') return 'dock';
  return 'float';
}
