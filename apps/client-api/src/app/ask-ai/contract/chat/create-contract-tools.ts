/**
 * Ask AI contract tools — queryContracts + getContractDetail → ContractsAskAiService.
 */

import { tool, type ToolSet } from 'ai';
import { z } from 'zod';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { ContractsAskAiService } from '../data/contracts-ask-ai.service.js';
import type { ListContractsAskAiRequestDto } from '../data/dto/list-contracts-ask-ai.request.dto.js';
import {
  CONTRACT_ASK_AI_SORT_COLUMNS,
  CONTRACT_ASK_AI_TABS,
} from '../data/dto-to-contract-form-ai-filters.js';
import {
  CONTRACT_DETAIL_FACTS,
  askedContractPageSize,
  contractDetailVisual,
  contractListVisual,
  formatContractDetailProse,
  formatContractListProse,
  tabsForContractQuestion,
  useContractTitle,
} from './package-contract.js';
import { formatAskAiBudgetSumProse } from '../../ask-ai-budget-sum.js';
import { askAiAccessDeniedProse } from '../../ask-ai-module-access.js';
import {
  askAiUnknownStatusProse,
  askAiUnknownStatuses,
} from './contract-ask-ai-status.js';

export const CONTRACT_AI = {
  defaultPageSize: 10,
  maxPageSize: 100,
  maxToolSteps: 1,
} as const;

const optionalStr = z.string().optional();
const optionalBool = z.boolean().optional();
const optionalNum = z.number().optional();

const status = z.union([z.string(), z.array(z.string()).min(1)]).optional();

const contractFilterShape = {
  page: optionalStr,
  pageSize: optionalStr.describe('Ignored. The server sets this from the question.'),
  tabTypes: z
    .array(z.enum(CONTRACT_ASK_AI_TABS))
    .optional()
    .describe(
      'Repository, including my repository → contractRepositoryMy and contractRepositoryTeam. Lifecycle with no single list named → myRequest, teamRequest, pendingApproval, approvedRequest, esignInitiated. One named list stays that one tab. my contracts with no repository word → contractRepositoryMy. team contracts → contractRepositoryTeam. SQL drops tabs this user cannot open. Never pass contractRepository.',
    ),
  sortColumns: z
    .array(z.enum(CONTRACT_ASK_AI_SORT_COLUMNS))
    .optional()
    .describe(
      'Order the whole list by these columns. Any non-JSON column, such as title, contractName, createdAt, contractEndDate, or budgetValue. Omit for the default newest-first order.',
    ),
  sortOrder: z
    .enum(['ASC', 'DESC'])
    .optional()
    .describe('One direction for every sortColumns value. DESC when omitted.'),
  submissionId: optionalStr,
  formSubmissionsCode: optionalStr,
  formSubmissionStatus: status.describe(
    'Exact request status: draft, submitted, pending, rejected, referback, esign-initiated, completed, executed. Pass the user word even when it is not in that list.',
  ),
  title: optionalStr.describe(
    'The contract name as the user says it, with or without quotes. Covers a pending contract and a repository contract.',
  ),
  formTypeCode: optionalStr,
  formTypeName: optionalStr,
  createdSource: z.enum(['form', 'import']).optional(),
  requestorName: optionalStr,
  requestorEmail: optionalStr,
  vendorName: optionalStr,
  vendorCode: optionalStr,
  FormSubmissionDepartmentName: optionalStr,
  FormSubmissionDepartmentCode: optionalStr,
  budgetValue: optionalNum,
  budgetMin: optionalNum,
  budgetMax: optionalNum,
  budgetCurrency: optionalStr,
  contractStartDateFrom: optionalStr.describe('YYYY-MM-DD from the date clock.'),
  contractStartDateTo: optionalStr,
  contractEndDateFrom: optionalStr,
  contractEndDateTo: optionalStr,
  renewalWindowDays: optionalNum,
  renewalDaysLeft: optionalNum,
  canRenew: optionalBool,
  formSubmissionCodeEndsWith: optionalStr,
  contractCodeEndsWith: optionalStr,
  levelOrder: optionalNum,
  levelDelegationApproval: optionalBool.describe(
    'The level allows delegation. Not "approved by a delegate".',
  ),
  workflowStatus: status.describe(
    'Level status: pending, upcoming, approved, rejected, referback, esign-initiated. Not for "has e-sign in the workflow" (use esign true).',
  ),
  roleName: optionalStr.describe('Exact role, e.g. EGM, Finance, Legal.'),
  approverUserName: optionalStr,
  approverUserEmail: optionalStr,
  isFinalApprover: optionalBool,
  groupApprovalResolution: z.enum(['anyone', 'majority', 'everyone']).optional(),
  actionAtFrom: optionalStr,
  actionAtTo: optionalStr,
  isCompleteStep: optionalBool,
  esign: optionalBool.describe(
    'True when the contract has e-sign in its workflow. Do not also set a status for that question.',
  ),
  witnessSign: optionalBool,
  isDelegated: optionalBool.describe(
    'True when that level was completed by a delegate. Pair with workflowStatus approved. Do not use alone.',
  ),
  isCurrentApprover: optionalBool.describe(
    'True with roleName for "waiting for EGM". Not for "waiting for my approval" (use tabTypes pendingApproval).',
  ),
  approvalLevelCountMin: optionalNum,
  approvalLevelCountMax: optionalNum,
  workflowApproverEmail: optionalStr,
  workflowApproverName: optionalStr,
  contractCode: optionalStr,
  contractName: optionalStr.describe('Do not use. Put the name on title.'),
  contractRepositoryStatus: status.describe(
    'Repository status: active, expired, renewal, amended, upcoming, suspended. No cancelled or closed.',
  ),
  inContractRepository: optionalBool,
  parentContractCode: optionalStr,
  parentContractName: optionalStr,
  parentContractStatus: status.describe(
    'Parent repository status: active, expired, renewal, amended, upcoming, suspended.',
  ),
  parentSubmissionId: optionalStr,
  hasParentContract: optionalBool,
  linkedContractCount: optionalNum,
  hasLinkedContracts: optionalBool,
  msa: optionalBool,
  msaType: z.enum(['msa_uploaded', 'msa_generated']).optional(),
  hasSupportingDocuments: optionalBool,
  supportingDocumentCount: optionalNum,
  counterpartySign: optionalBool,
  createdAtFrom: optionalStr,
  createdAtTo: optionalStr,
  updatedAtFrom: optionalStr,
  updatedAtTo: optionalStr,
} as const;

function toListQuery(raw: Record<string, unknown>): ListContractsAskAiRequestDto {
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

export function createContractTools(deps: {
  contracts: ContractsAskAiService;
  session: UserSession;
  message?: string;
  selectedContractId?: string;
}): ToolSet {
  const { contracts, session, selectedContractId } = deps;
  const forcedTabs = tabsForContractQuestion(deps.message ?? '');

  return {
    queryContracts: tool({
      description:
        'List, count, or sum budget for contracts. One call. Sum/total budget → mode=sum (uses SQL totalBudgetSum; any filters). A contract named in the question, with no code, is title set to those words. Do not ask for a code. Do not set contractName. "Waiting for my approval" → tabTypes ["pendingApproval"] only. "Waiting for EGM" → isCurrentApprover true and roleName EGM. "Approved by a delegate" → isDelegated true and workflowStatus approved. "Has e-sign in the workflow" → esign true. "Recent" or "latest" → list with no date filter. Copy summaryProse even when it is 0. If you mapped a status word, say there is no status named that word and name the status you used. Do not call again.',
      inputSchema: z.object({
        mode: z
          .enum(['count', 'list', 'sum'])
          .default('list')
          .describe(
            'sum = total budget for the filters (totalBudgetSum). list = rows. count = how many.',
          ),
        ...contractFilterShape,
      }),
      execute: async (input) => {
        const { mode, ...filters } = input;
        const unknown = askAiUnknownStatuses(filters as Record<string, unknown>);
        if (unknown.blocked.length) {
          return {
            mode,
            totalContracts: 0,
            items: [],
            summaryProse: askAiUnknownStatusProse(unknown.blocked),
            instruction: 'Copy summaryProse. Do not add statuses that were not in the result.',
          };
        }
        const query = toListQuery(filters as Record<string, unknown>);
        useContractTitle(query);
        if (forcedTabs) query.tabTypes = forcedTabs;
        query.pageSize =
          mode === 'sum'
            ? '1'
            : String(askedContractPageSize(deps.message ?? ''));
        if (!query.page) query.page = '1';
        let result;
        try {
          result = await contracts.list(query, session);
        } catch (err) {
          const denied = askAiAccessDeniedProse(err);
          if (denied) {
            return {
              mode,
              totalContracts: 0,
              totalBudgetSum: null,
              items: [],
              summaryProse: denied,
              visual: null,
              instruction: 'Copy summaryProse exactly. Do not invent access.',
            };
          }
          throw err;
        }
        const note = unknown.dropped.length
          ? `${askAiUnknownStatusProse(unknown.dropped, 'the statuses that exist')}\n`
          : '';
        const currency = result.items[0]?.budgetCurrency ?? null;
        if (mode === 'sum') {
          const summaryProse = `${note}${formatAskAiBudgetSumProse(result.totalBudgetSum, {
            currency,
            matchedCount: result.totalContracts,
            noun: result.totalContracts === 1 ? 'contract' : 'contracts',
          })}`;
          return {
            mode,
            totalContracts: result.totalContracts,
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
        const summaryProse = `${note}${formatContractListProse(result.totalContracts, result.items)}`;
        return {
          mode,
          totalContracts: result.totalContracts,
          totalBudgetSum: result.totalBudgetSum,
          items: result.items,
          tabTypes: (query.tabTypes ?? '').split(',').filter(Boolean),
          summaryProse,
          visual: contractListVisual(deps.message ?? '', result.totalContracts, result.items),
          instruction:
            'Copy summaryProse exactly, including line breaks. When a status word was mapped, add one sentence: no status named X; showing Y. Never invent totals.',
        };
      },
    }),

    getContractDetail: tool({
      description:
        'One contract by contractCode, formSubmissionsCode, or submissionId. When the user names fields, pass only those in facts. focus=workflow for the approval ladder. Omit facts only for a full card.',
      inputSchema: z.object({
        contractCode: optionalStr,
        formSubmissionsCode: optionalStr,
        submissionId: optionalStr,
        focus: z.enum(['summary', 'workflow', 'auto']).default('auto'),
        facts: z.array(z.enum(CONTRACT_DETAIL_FACTS)).optional(),
      }),
      execute: async (input) => {
        const focus = input.focus ?? 'auto';
        const submissionId = await contracts.resolveSubmissionId(
          input.submissionId ||
            (input.contractCode || input.formSubmissionsCode ? undefined : selectedContractId),
        );
        if (!input.contractCode && !input.formSubmissionsCode && !submissionId) {
          return { found: false, summaryProse: 'Please provide a contract code or id.' };
        }
        let result;
        try {
          result = await contracts.list(
            toListQuery({
              contractCode: input.contractCode,
              formSubmissionsCode: input.formSubmissionsCode,
              submissionId,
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
          summaryProse: formatContractDetailProse(item, focus, input.facts),
          visual: contractDetailVisual(item, focus, input.facts),
          instruction: 'Copy summaryProse. It already contains only the fields that were asked.',
        };
      },
    }),
  };
}
