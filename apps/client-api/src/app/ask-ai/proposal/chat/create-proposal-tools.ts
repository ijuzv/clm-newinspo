/**
 * Ask AI proposal tools — queryProposals + getProposalDetail → ProposalsAskAiService.
 */

import { tool, type ToolSet } from 'ai';
import { z } from 'zod';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { ProposalsAskAiService } from '../data/proposals-ask-ai.service.js';
import type { ListProposalsAskAiRequestDto } from '../data/dto/list-proposals-ask-ai.request.dto.js';
import {
  formatProposalCountProse,
  formatProposalDetailProse,
  formatProposalListProse,
  formatProposalVendorNames,
  packageProposalDetail,
  packageProposalSummaryRow,
  proposalDetailVisual,
  proposalListVisual,
  proposalNamesVisual,
  proposalListRoleFocus,
  type ProposalDetailFocus,
} from './package-proposal.js';
import { askAiAccessDeniedProse } from '../../ask-ai-module-access.js';
import { askedAskAiPageSize } from '../../asked-page-size.js';
import { PROPOSAL_ASK_AI_SORT_COLUMNS } from '../data/dto-to-proposal-form-ai-filters.js';
import {
  INVITATION_CASCADE_VIEWED,
  PROPOSAL_ASK_AI_APPROVAL_STATUS,
  PROPOSAL_ASK_AI_EVALUATION_STATUS,
  PROPOSAL_ASK_AI_INVITATION_STATUS,
  PROPOSAL_ASK_AI_PROPOSAL_STATUS,
  resolveProposalStatusBreakdown,
} from './proposal-ask-ai-status.js';

export const PROPOSAL_AI = {
  defaultPageSize: 10,
  maxPageSize: 100,
  maxToolSteps: 1,
} as const;

/** Optional string filters — keys match Nest list DTO / SQL allowlist. */
const optionalStr = z.string().optional();
const optionalBool = z.boolean().optional();
const optionalNum = z.number().optional();

const proposalStatusEnum = z.enum(PROPOSAL_ASK_AI_PROPOSAL_STATUS);
const invitationStatusEnum = z.enum(PROPOSAL_ASK_AI_INVITATION_STATUS);
const evaluationStatusEnum = z.enum(PROPOSAL_ASK_AI_EVALUATION_STATUS);
const approvalStatusEnum = z.enum(PROPOSAL_ASK_AI_APPROVAL_STATUS);

/** One value or list (OR). Root schema — no alternate free-text statuses. */
function statusFilter<T extends z.ZodTypeAny>(item: T) {
  return z.union([item, z.array(item).min(1)]).optional();
}

const startSourceEnum = z.enum(['manual', 'system']);

const proposalFilterShape = {
  page: optionalStr,
  pageSize: optionalStr.describe('Ignored. The server sets this from the question.'),
  sortColumns: z
    .array(z.enum(PROPOSAL_ASK_AI_SORT_COLUMNS))
    .optional()
    .describe(
      'Order results. recent/latest → omit (default proposalSubmissionDate DESC). amount → proposalAmount. One sortOrder for all.',
    ),
  sortOrder: z
    .enum(['ASC', 'DESC'])
    .optional()
    .describe('One direction for every sortColumns value. DESC when omitted.'),
  proposalSubmissionId: optionalStr,
  rfpSubmissionId: optionalStr.describe(
    'Selected RFP chip id. Nest maps to rfpNumber for SQL.',
  ),
  proposalCode: optionalStr,
  proposalStatus: statusFilter(proposalStatusEnum).describe(
    'submitted|open|under review|need_clarification|selected|rejected|withdrawn|declined. Clarification pending → need_clarification + openClarificationCountMin=1. Completed/done/over → [selected, rejected]. Exact values only.',
  ),
  currency: optionalStr,
  vendorName: optionalStr.describe(
    'Vendor display name; ILIKE contains. Prefer this over vendorCode.',
  ),
  vendorCode: optionalStr.describe(
    'Organisation code; case-insensitive. Prefer vendorName for display names.',
  ),
  vendorRepresentativeName: optionalStr,
  vendorRepresentativeEmail: optionalStr,
  rfpNumber: optionalStr.describe('RFP code; prefer over rfpName when known.'),
  rfpName: optionalStr,
  invitationStatus: statusFilter(invitationStatusEnum).describe(
    `invited|viewed|expired|responded. Viewed-by → [${INVITATION_CASCADE_VIEWED.join(',')}]. Invited(ever) → OMIT this field + statusBreakdown=invitation. Exact "in invited/in viewed" → single value.`,
  ),
  evaluationStatus: statusFilter(evaluationStatusEnum).describe(
    'completed|skipped. completed = recommend/not-recommend done only (NOT proposal completed; NOT level done).',
  ),
  recommendation: optionalStr,
  proposalEvaluationApproverEmail: optionalStr.describe(
    'For final/current approver me: copy Signed-in user email from system context exactly. With isFinalApprover or isCurrentApprover.',
  ),
  proposalEvaluationApproverName: optionalStr,
  evaluatorDepartmentName: optionalStr.describe(
    'Evaluator department name — NOT workflow role. Use roleName for workflow roles.',
  ),
  evaluatorDepartmentCode: optionalStr,
  approvalStatus: statusFilter(approvalStatusEnum).describe(
    'pending|approved|upcoming. pending = workflow level waiting. approved = level done.',
  ),
  roleName: optionalStr.describe(
    'Workflow approval role (Finance, Legal, EGM…). Case-insensitive.',
  ),
  delegateUserName: optionalStr,
  delegateUserEmail: optionalStr,
  contractCode: optionalStr,
  proposalCodeEndsWith: optionalStr,
  withdrawReason: optionalStr,
  declineReason: optionalStr,
  vendorInvitationSent: startSourceEnum.optional().describe('manual | system'),
  proposalEvaluationStarted: startSourceEnum
    .optional()
    .describe('manual | system'),
  showPricingCriteria: optionalBool,
  isProposalEvaluation: optionalBool,
  isFinalApprover: optionalBool.describe(
    'True for final approver level (combine with roleName when a role is named).',
  ),
  hasDelegation: optionalBool,
  isDelegated: optionalBool,
  isCurrentApprover: optionalBool,
  isAwarded: optionalBool,
  hasProposalDocuments: optionalBool,
  proposalAmount: optionalNum,
  proposalAmountMin: optionalNum.describe('Inclusive >= ("at least" / "greater than or equal")'),
  proposalAmountMax: optionalNum.describe('Inclusive <= ("at most")'),
  levelOrder: optionalNum,
  score: optionalNum,
  evaluationApprovalCount: optionalNum,
  proposalDocumentCount: optionalNum,
  clarificationCount: optionalNum,
  clarificationCountMin: optionalNum,
  clarificationCountMax: optionalNum,
  openClarificationCount: optionalNum,
  openClarificationCountMin: optionalNum.describe(
    'Inclusive >=. Clarification pending → 1 with proposalStatus=need_clarification.',
  ),
  openClarificationCountMax: optionalNum,
  answeredClarificationCount: optionalNum,
  answeredClarificationCountMin: optionalNum.describe(
    'Inclusive >=. Proposals with answered clarifications → 1. Count/list proposals, do not sum questions.',
  ),
  answeredClarificationCountMax: optionalNum,
  clarificationEndDate: optionalStr,
  clarificationEndDateFrom: optionalStr.describe(
    'YYYY-MM-DD. Clarification window end From. "ends next month" → Date clock next-month From. Always available — never say unavailable.',
  ),
  clarificationEndDateTo: optionalStr.describe(
    'YYYY-MM-DD. Clarification window end To. "ends next month" → Date clock next-month To.',
  ),
  proposalSubmissionDateFrom: optionalStr,
  proposalSubmissionDateTo: optionalStr,
  evaluationStartDateFrom: optionalStr,
  evaluationStartDateTo: optionalStr,
  evaluationSubmittedDateFrom: optionalStr,
  evaluationSubmittedDateTo: optionalStr,
  evaluationCompletedAtFrom: optionalStr,
  evaluationCompletedAtTo: optionalStr,
  levelCompletedDateFrom: optionalStr,
  levelCompletedDateTo: optionalStr,
  awardedDateFrom: optionalStr.describe(
    'YYYY-MM-DD. Recently → last 30 days From. Last month → clock last-month From.',
  ),
  awardedDateTo: optionalStr.describe(
    'YYYY-MM-DD. Recently → Today. Last month → clock last-month To.',
  ),
  respondedAtFrom: optionalStr,
  respondedAtTo: optionalStr,
  invitationAtFrom: optionalStr.describe(
    'YYYY-MM-DD. Invitation sent From. "invited last month" → Date clock last-month From.',
  ),
  invitationAtTo: optionalStr.describe(
    'YYYY-MM-DD. Invitation sent To. Relative asks → Date clock To bound.',
  ),
  viewedAtFrom: optionalStr,
  viewedAtTo: optionalStr,
  declinedAtFrom: optionalStr,
  declinedAtTo: optionalStr,
  withdrawDateFrom: optionalStr,
  withdrawDateTo: optionalStr,
  declinedDateFrom: optionalStr,
  declinedDateTo: optionalStr,
} as const;

function toListQuery(
  raw: Record<string, unknown>,
): ListProposalsAskAiRequestDto {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (value == null || value === '') continue;
    if (Array.isArray(value)) {
      const joined = value.map(String).filter(Boolean).join(',');
      if (joined) out[key] = joined;
      continue;
    }
    if (typeof value === 'boolean' || typeof value === 'number') {
      out[key] = String(value);
      continue;
    }
    out[key] = String(value);
  }
  return out as ListProposalsAskAiRequestDto;
}

export function createProposalTools(deps: {
  proposals: ProposalsAskAiService;
  session: UserSession;
  message?: string;
}): ToolSet {
  const { proposals, session } = deps;

  return {
    queryProposals: tool({
      description:
        'List or count proposals. One path per intent. Prefer mode=list. Do not sum proposal amounts (no totalBudgetSum). Pass sortColumns + sortOrder when the user asks for an order; recent/latest → omit sort. Vendor names only (invited vendors for an RFP) → lines=vendorNames and omit statusBreakdown. Completed/done→proposalStatus [selected,rejected]. Clarification pending→proposalStatus need_clarification + openClarificationCountMin=1. Answered clarifications→answeredClarificationCountMin=1 (count proposals, do not sum questions). Viewed-by→invitationStatus [viewed,responded]. Invited(ever)→omit invitationStatus + statusBreakdown=invitation. Clarification ends next month→clarificationEndDateFrom/To from Date clock (never say unavailable; never ask for code). Relative dates→Date clock. Final approver me→isFinalApprover + proposalEvaluationApproverEmail=Signed-in email.',
      inputSchema: z.object({
        mode: z
          .enum(['count', 'list'])
          .default('list')
          .describe(
            'list = rows with totals. count = bare totals when no rows needed. Prefer list.',
          ),
        statusBreakdown: z
          .enum(['invitation', 'proposal', 'auto', 'none'])
          .default('auto')
          .describe(
            'invitation = section by invitationStatus (invited ever / viewed-by). proposal = section by proposalStatus (completed). auto = from multi-value filters. none = flat list. Omit when lines=vendorNames.',
          ),
        lines: z
          .enum(['full', 'vendorNames'])
          .optional()
          .describe(
            'vendorNames = numbered vendor names only. Use for "vendor names" / "who was invited". full or omit = proposal lines.',
          ),
        ...proposalFilterShape,
      }),
      execute: async (input) => {
        const { mode, statusBreakdown, lines, ...filters } = input;
        let query = toListQuery(filters as Record<string, unknown>);
        query = {
          ...query,
          pageSize: String(
            askedAskAiPageSize(deps.message ?? '', PROPOSAL_AI.maxPageSize),
          ),
        };
        if (!query.page) {
          query = { ...query, page: '1' };
        }

        let result;
        try {
          result = await proposals.list(query, session);
        } catch (err) {
          const denied = askAiAccessDeniedProse(err);
          if (denied) {
            return {
              mode,
              total: 0,
              totalSubmissions: 0,
              items: [],
              summaryProse: denied,
              visual: null,
              instruction: 'Copy summaryProse exactly. Do not invent access.',
            };
          }
          throw err;
        }
        const roleFocus = proposalListRoleFocus(query);
        const items = result.items.map((row) =>
          packageProposalSummaryRow(row, roleFocus),
        );
        const total = result.totalSubmissions;
        const breakdown = resolveProposalStatusBreakdown({
          statusBreakdown,
          invitationStatus: filters.invitationStatus,
          proposalStatus: filters.proposalStatus,
        });
        // ponytail: count mode still returns list prose + items — bare totals hid the matches users expect
        const summaryProse =
          lines === 'vendorNames'
            ? formatProposalVendorNames(items)
            : mode === 'count' && items.length === 0
              ? formatProposalCountProse(total)
              : formatProposalListProse(total, items, roleFocus, breakdown);

        const visual =
          lines === 'vendorNames'
            ? proposalNamesVisual(items)
            : items.length
              ? proposalListVisual(deps.message ?? '', total, items)
              : total > 0
                ? { kind: 'stats' as const, rows: [{ label: 'Total', value: total, note: total === 1 ? 'proposal' : 'proposals' }] }
                : null;
        return {
          mode,
          total,
          totalSubmissions: total,
          items,
          summaryProse,
          visual,
          instruction:
            'Copy summaryProse for the answer. Never invent totals. Never mention tool or filter names to the user.',
        };
      },
    }),

    getProposalDetail: tool({
      description:
        'One proposal by code or id. focus=summary for details; focus=workflow for full level ladder (role + approvalStatus per level); scores/documents when asked.',
      inputSchema: z.object({
        proposalCode: optionalStr,
        proposalSubmissionId: optionalStr,
        focus: z
          .enum(['summary', 'workflow', 'scores', 'documents', 'auto'])
          .default('auto')
          .describe(
            'workflow = all workflowLevels. summary/auto = card details. Do not use queryProposals for workflow-of-one.',
          ),
      }),
      execute: async (input) => {
        const focus = (input.focus ?? 'auto') as ProposalDetailFocus;
        if (!input.proposalCode && !input.proposalSubmissionId) {
          return {
            found: false,
            summaryProse:
              'Please provide a proposal code or id to look up details.',
          };
        }
        const query = toListQuery({
          proposalCode: input.proposalCode,
          proposalSubmissionId: input.proposalSubmissionId,
          page: '1',
          pageSize: '1',
        });
        let result;
        try {
          result = await proposals.list(query, session);
        } catch (err) {
          const denied = askAiAccessDeniedProse(err);
          if (denied) {
            return { found: false, summaryProse: denied };
          }
          throw err;
        }
        const row = result.items[0];
        if (!row) {
          return {
            found: false,
            summaryProse: 'No proposal matched that code or id.',
          };
        }
        const packed = packageProposalDetail(row, focus);
        return {
          found: true,
          focus: focus === 'auto' ? 'summary' : focus,
          item: packed,
          summaryProse: formatProposalDetailProse(packed, focus),
          visual: proposalDetailVisual(packed, focus),
          instruction:
            'Copy summaryProse. Do not dump JSON blobs unless focus needs them. Never mention tool names.',
        };
      },
    }),
  };
}

export type ProposalToolSet = ReturnType<typeof createProposalTools>;
