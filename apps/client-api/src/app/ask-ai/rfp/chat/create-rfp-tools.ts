/**
 * Ask AI RFP tools — queryRfps + getRfpDetail → RfpsAskAiService.
 */

import { tool, type ToolSet } from 'ai';
import { z } from 'zod';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { RfpsAskAiService } from '../data/rfps-ask-ai.service.js';
import type { ListRfpsAskAiRequestDto } from '../data/dto/list-rfps-ask-ai.request.dto.js';
import {
  RFP_ASK_AI_SORT_COLUMNS,
  RFP_ASK_AI_TABS,
} from '../data/dto-to-rfp-form-ai-filters.js';
import {
  formatRfpDetailProse,
  formatRfpListProse,
  RFP_DETAIL_FACTS,
  rfpDetailVisual,
  rfpListVisual,
} from './package-rfp.js';
import {
  RFP_ASK_AI_LEVEL_STATUS,
  RFP_ASK_AI_STATUS,
} from './rfp-ask-ai-status.js';
import { formatAskAiBudgetSumProse } from '../../ask-ai-budget-sum.js';
import { askAiAccessDeniedProse } from '../../ask-ai-module-access.js';
import { askedAskAiPageSize } from '../../asked-page-size.js';

export const RFP_AI = {
  defaultPageSize: 10,
  maxPageSize: 100,
  maxToolSteps: 1,
} as const;

const optionalStr = z.string().optional();
const optionalBool = z.boolean().optional();
const optionalNum = z.number().optional();

const rfpFilterShape = {
  page: optionalStr,
  pageSize: optionalStr.describe('Ignored. The server sets this from the question.'),
  tabTypes: z
    .array(z.enum(RFP_ASK_AI_TABS))
    .optional()
    .describe(
      'Only when the user names a list. pendingApproval = waiting for my approval (do not also set isCurrentApprover). Omit for every tab they may see.',
    ),
  sortColumns: z
    .array(z.enum(RFP_ASK_AI_SORT_COLUMNS))
    .optional()
    .describe(
      'Order the whole list by these columns. Any non-JSON column, such as title, rfpNumber, createdAt, submissionDeadline, or budgetValue. Omit for the default newest-first order.',
    ),
  sortOrder: z
    .enum(['ASC', 'DESC'])
    .optional()
    .describe('One direction for every sortColumns value. DESC when omitted.'),
  rfpSubmissionId: optionalStr,
  rfpNumber: optionalStr,
  title: optionalStr,
  rfpStatus: z
    .union([z.enum(RFP_ASK_AI_STATUS), z.array(z.enum(RFP_ASK_AI_STATUS)).min(1)])
    .optional()
    .describe('Exact status from the status block. Map wording there; do not invent values.'),
  rfpCategory: optionalStr,
  rfpType: optionalStr,
  priority: optionalStr,
  rfpNumberEndsWith: optionalStr,
  requestorName: optionalStr,
  requestorEmail: optionalStr,
  RfpDepartmentName: optionalStr.describe('Department the RFP belongs to. Exact name.'),
  budgetType: optionalStr,
  budgetValue: optionalNum,
  budgetMin: optionalNum,
  budgetMax: optionalNum,
  budgetCurrency: optionalStr,
  taxIncluded: optionalBool,
  submissionStartDateFrom: optionalStr.describe('YYYY-MM-DD from the date clock.'),
  submissionStartDateTo: optionalStr,
  submissionDeadlineFrom: optionalStr,
  submissionDeadlineTo: optionalStr,
  createdAtFrom: optionalStr.describe('Recent RFPs: clock window. Results are not date-sorted.'),
  createdAtTo: optionalStr,
  updatedAtFrom: optionalStr,
  updatedAtTo: optionalStr,
  actionAtFrom: optionalStr.describe('When this approval level acted.'),
  actionAtTo: optionalStr,
  workflowSetupName: optionalStr,
  workflowSetupStatus: optionalStr,
  setupLevelOrder: optionalNum,
  approverType: optionalStr,
  levelDelegationApproval: optionalBool.describe(
    'The level allows delegation. Not "approved by a delegate".',
  ),
  workflowLevelStatus: z
    .union([
      z.enum(RFP_ASK_AI_LEVEL_STATUS),
      z.array(z.enum(RFP_ASK_AI_LEVEL_STATUS)).min(1),
    ])
    .optional(),
  roleName: optionalStr.describe('Exact role, e.g. EGM, Finance, Legal.'),
  isFinalApprover: optionalBool,
  isCurrentApprover: optionalBool.describe(
    'True with roleName for "waiting for EGM". Not for "waiting for my approval" (use tabTypes pendingApproval).',
  ),
  isDelegated: optionalBool.describe(
    'True when that level was approved by a delegate. Pair with workflowLevelStatus=approved. Do not use alone.',
  ),
  groupApprovalResolution: optionalStr,
  workflowApproverEmail: optionalStr,
  workflowApproverName: optionalStr,
  approvalLevelCountMin: optionalNum,
  approvalLevelCountMax: optionalNum,
  proposalCountMin: optionalNum,
  proposalCountMax: optionalNum,
  submittedProposalCountMin: optionalNum,
  submittedProposalCountMax: optionalNum,
  proposalId: optionalStr,
  clarificationQuestionsCountMin: optionalNum,
  openClarificationCountMin: optionalNum,
  clarificationAnsweredCountMin: optionalNum,
  hasRfpDocuments: optionalBool,
  documentCountMin: optionalNum,
  cancellationComments: optionalStr,
} as const;

function toListQuery(raw: Record<string, unknown>): ListRfpsAskAiRequestDto {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (value == null || value === '') continue;
    if (Array.isArray(value)) {
      const joined = value.map(String).filter(Boolean).join(',');
      if (joined) out[key] = joined;
      continue;
    }
    out[key] = String(value);
  }
  return out;
}

export function createRfpTools(deps: {
  rfps: RfpsAskAiService;
  session: UserSession;
  message?: string;
  /** Chip id used when getRfpDetail is called without a number or id. */
  selectedRfpId?: string;
}): ToolSet {
  const { rfps, session, selectedRfpId } = deps;

  return {
    queryRfps: tool({
      description:
        'List, count, or sum budget for RFPs. One call. Sum/total budget → mode=sum (SQL totalBudgetSum; any filters). Pass sortColumns + sortOrder when the user asks for an order; recent/latest → omit sort. "Waiting for my approval" → tabTypes ["pendingApproval"] only. "Waiting for EGM" → isCurrentApprover true and roleName EGM. "Approved by a delegate" → isDelegated true and workflowLevelStatus approved, nothing else. Copy summaryProse even when it is 0. Do not call again.',
      inputSchema: z.object({
        mode: z
          .enum(['count', 'list', 'sum'])
          .default('list')
          .describe(
            'sum = total budget for the filters (totalBudgetSum). list = rows. count = how many.',
          ),
        ...rfpFilterShape,
      }),
      execute: async (input) => {
        const { mode, ...filters } = input;
        const query = toListQuery(filters as Record<string, unknown>);
        query.pageSize =
          mode === 'sum'
            ? '1'
            : String(askedAskAiPageSize(deps.message ?? '', RFP_AI.maxPageSize));
        if (!query.page) query.page = '1';
        let result;
        try {
          result = await rfps.list(query, session);
        } catch (err) {
          const denied = askAiAccessDeniedProse(err);
          if (denied) {
            return {
              mode,
              totalRfps: 0,
              totalBudgetSum: null,
              items: [],
              summaryProse: denied,
              visual: null,
              instruction: 'Copy summaryProse exactly. Do not invent access.',
            };
          }
          throw err;
        }
        if (mode === 'sum') {
          const currency = result.items[0]?.budgetCurrency ?? null;
          const summaryProse = formatAskAiBudgetSumProse(result.totalBudgetSum, {
            currency,
            matchedCount: result.totalRfps,
            noun: result.totalRfps === 1 ? 'RFP' : 'RFPs',
          });
          return {
            mode,
            totalRfps: result.totalRfps,
            totalBudgetSum: result.totalBudgetSum,
            items: [],
            summaryProse,
            visual: {
              kind: 'stats' as const,
              rows: [
                {
                  label: 'Total budget',
                  value: result.totalBudgetSum ?? 0,
                  note: currency ?? undefined,
                },
              ],
            },
            instruction: 'Copy summaryProse exactly. Never invent a budget sum.',
          };
        }
        const summaryProse = formatRfpListProse(result.totalRfps, result.items);
        return {
          mode,
          totalRfps: result.totalRfps,
          totalBudgetSum: result.totalBudgetSum,
          items: result.items,
          summaryProse,
          visual: rfpListVisual(deps.message ?? '', result.totalRfps, result.items),
          instruction:
            'Copy summaryProse. One line per RFP. matchesAsk marks the level the question named. Never invent totals.',
        };
      },
    }),

    getRfpDetail: tool({
      description:
        'One RFP by rfpNumber or rfpSubmissionId. When the user names fields (budget, deadline, category, …), pass only those in facts. focus=workflow for the approval ladder. Omit facts only for a full card.',
      inputSchema: z.object({
        rfpNumber: optionalStr,
        rfpSubmissionId: optionalStr,
        focus: z.enum(['summary', 'workflow', 'auto']).default('auto'),
        facts: z
          .array(z.enum(RFP_DETAIL_FACTS))
          .optional()
          .describe(
            'Only the fields asked. budget+deadline → ["budget","deadline"]. category → ["category"]. Omit for a full card or workflow.',
          ),
      }),
      execute: async (input) => {
        const focus = input.focus ?? 'auto';
        const rfpSubmissionId =
          input.rfpSubmissionId || (input.rfpNumber ? undefined : selectedRfpId);
        if (!input.rfpNumber && !rfpSubmissionId) {
          return {
            found: false,
            summaryProse: 'Please provide an RFP number or id.',
          };
        }
        let result;
        try {
          result = await rfps.list(
            toListQuery({
              rfpNumber: input.rfpNumber,
              rfpSubmissionId,
              page: '1',
              pageSize: '1',
            }),
            session,
          );
        } catch (err) {
          const denied = askAiAccessDeniedProse(err);
          if (denied) {
            return { found: false, summaryProse: denied };
          }
          throw err;
        }
        const item = result.items[0];
        return {
          found: Boolean(item),
          focus: focus === 'auto' ? 'summary' : focus,
          item: item ?? null,
          summaryProse: formatRfpDetailProse(item, focus, input.facts),
          visual: rfpDetailVisual(item, focus, input.facts),
          instruction:
            'Copy summaryProse. It already contains only the fields that were asked.',
        };
      },
    }),
  };
}
