/**
 * Ask AI turn: guards, domain route, then contract, RFP, proposal, or vendor.
 * The client saves the thread. This service does not write history.
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createAmazonBedrock } from '@ai-sdk/amazon-bedrock';
import { fromNodeProviderChain } from '@aws-sdk/credential-providers';
import { PrismaService } from '@clm/client-database';
import { streamText, stepCountIs, type LanguageModel } from 'ai';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ContractsAskAiService } from '../contract/data/contracts-ask-ai.service.js';
import {
  CONTRACT_AI,
  createContractTools,
} from '../contract/chat/create-contract-tools.js';
import { formatContractDetailProse } from '../contract/chat/package-contract.js';
import {
  buildContractContextBlock,
  buildContractSystemPrompt,
  selectedContractChip,
} from '../contract/chat/contract.prompt.js';
import { ProposalsAskAiService } from '../proposal/data/proposals-ask-ai.service.js';
import {
  createProposalTools,
  PROPOSAL_AI,
} from '../proposal/chat/create-proposal-tools.js';
import {
  formatProposalDetailProse,
  packageProposalDetail,
} from '../proposal/chat/package-proposal.js';
import {
  buildProposalContextBlock,
  buildProposalSystemPrompt,
} from '../proposal/chat/proposal.prompt.js';
import { RfpsAskAiService } from '../rfp/data/rfps-ask-ai.service.js';
import { formatRfpDetailProse } from '../rfp/chat/package-rfp.js';
import { createRfpTools, RFP_AI } from '../rfp/chat/create-rfp-tools.js';
import {
  asksForLinkedRfp,
  buildRfpContextBlock,
  buildRfpSystemPrompt,
  isRfpPortfolioAsk,
  isRfpStatusReply,
  rfpTurnMessage,
  selectedRfpChip,
} from '../rfp/chat/rfp.prompt.js';
import { VendorsAskAiService } from '../vendor/data/vendors-ask-ai.service.js';
import {
  createVendorAskAiTools,
  VENDOR_AI,
} from '../vendor/chat/create-vendor-tools.js';
import { formatVendorDetailProse } from '../vendor/chat/package-vendor.js';
import {
  buildVendorAskAiSystemPrompt,
  buildVendorContextBlock,
  selectedVendorChips,
} from '../vendor/chat/vendor.prompt.js';
import {
  buildProductHelpContextBlock,
  buildProductHelpSystemPrompt,
  PRODUCT_HELP_NO_MATCH,
} from '../product-help/product-help.prompt.js';
import { retrieveGuideChunks } from '../product-help/retrieve-guide-chunks.js';
import {
  ASK_AI_HISTORY_TURNS,
  ASK_AI_OFF_TOPIC,
  ASK_AI_SERVICE_UNAVAILABLE,
  askAiEarlyText,
  isAskAiInfraFailure,
} from './chat-policy.js';
import {
  applyCurrentMessageDomain,
  askAiContextFlags,
  buildAskAiHistoryDigest,
  inferAskAiDomainFromContext,
  inferAskAiDomainFromHistory,
  inferAskAiDomainFromText,
  routeAskAiDomain,
  shouldAnswerSelectedItems,
  type AskAiDomainRoute,
} from './chat-router.js';

export type AskAiChatRequest = {
  message: string;
  conversationId?: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  context?: Array<{
    id: string;
    kind: 'contract' | 'vendor' | 'proposal' | 'rfp';
    label: string;
  }>;
  locale?: string;
  timeZone?: string;
};

export type AskAiDomain = 'contract' | 'rfp' | 'proposal' | 'vendor' | 'product_help';

export type AskAiEarlyExit = { earlyText: string };

export type AskAiStreamResult = {
  askAiDomain: AskAiDomain;
  fullStream: AsyncIterable<{
    type: string;
    toolName?: string;
    input?: unknown;
    output?: unknown;
    error?: unknown;
  }>;
  steps: PromiseLike<readonly unknown[]>;
  usage: PromiseLike<
    { inputTokens?: number; outputTokens?: number; totalTokens?: number } | undefined
  >;
  finalStep: PromiseLike<{
    model: { provider?: string; modelId?: string };
    response?: { modelId?: string };
  }>;
};

type AskAiTraceSink = (stage: string, entry: Record<string, unknown>) => void;
const turnStore = new AsyncLocalStorage<{ turn: string; sink?: AskAiTraceSink }>();

export function runAskAiTurn<T>(fn: () => T): T {
  return turnStore.run({ turn: randomUUID().slice(0, 8) }, fn);
}

export function setAskAiTraceSink(sink: AskAiTraceSink): void {
  const store = turnStore.getStore();
  if (store) store.sink = sink;
}

export function askAiTrace(stage: string, data: Record<string, unknown>): void {
  const store = turnStore.getStore();
  const entry = { turn: store?.turn, ...data };
  console.log(`[Ask AI ${stage}]`, entry);
  store?.sink?.(stage, entry);
}

export function summarizeToolOutput(output: unknown): Record<string, unknown> {
  if (!output || typeof output !== 'object') return { output };
  const o = output as Record<string, unknown>;
  const summary: Record<string, unknown> = {};
  for (const key of ['error', 'total', 'count', 'totalBudgetSum', 'totalContracts', 'totalRfps', 'totalSubmissions'] as const) {
    if (o[key] !== undefined) summary[key] = o[key];
  }
  if (Array.isArray(o.items)) summary.items = o.items.length;
  if (Array.isArray(o.tabTypes)) summary.tabTypes = o.tabTypes;
  if (typeof o.summaryProse === 'string') summary.heading = o.summaryProse.split('\n')[0];
  return summary;
}

export function llmResponseMeta(finalStep: {
  model: { provider?: string; modelId?: string };
  response?: { modelId?: string };
}): { provider: string | null; modelName: string | null } {
  const modelId = finalStep.response?.modelId ?? finalStep.model.modelId ?? '';
  const resource = modelId.trim().split('/').at(-1) ?? '';
  return {
    provider: finalStep.model.provider ?? null,
    modelName: resource ? resource.replace(/^(?:[a-z]{2}\.)?anthropic\./i, '') : null,
  };
}

function responseLanguageInstruction(locale?: string): string {
  if (locale?.toLowerCase().startsWith('ar')) {
    return `\n\nResponse language: Reply in Arabic. Translate all explanatory prose, headings, labels, and summaries into Arabic. Preserve contract titles, vendor names, codes, IDs, dates, currencies, and other values returned by tools exactly as provided. Use tool summary prose as factual input; do not copy its English wording verbatim.`;
  }
  return `\n\nResponse language: Reply in English. Preserve contract titles, vendor names, codes, IDs, dates, currencies, and other values returned by tools exactly as provided.`;
}

@Injectable()
export class AskAiChatService {
  constructor(
    private readonly db: PrismaService,
    private readonly contractsAskAi: ContractsAskAiService,
    private readonly rfpsAskAi: RfpsAskAiService,
    private readonly proposalsAskAi: ProposalsAskAiService,
    private readonly vendorsAskAi: VendorsAskAiService,
  ) {}

  async chat(
    dto: AskAiChatRequest,
    session: UserSession,
  ): Promise<AskAiStreamResult | AskAiEarlyExit> {
    const message = dto.message?.trim() ?? '';
    const isArabic = dto.locale?.toLowerCase().startsWith('ar') ?? false;
    const early = askAiEarlyText(message, { isArabic, history: dto.history });
    if (early) return { earlyText: early };

    if (shouldAnswerSelectedItems(message, dto.context)) {
      const text = await this.selectedItemsText(dto, session);
      askAiTrace('route', {
        router: 'chips',
        kinds: (dto.context ?? []).map((chip) => chip.kind),
        next: 'selected items',
      });
      return { earlyText: text };
    }

    if (!bedrockEnabled()) {
      throw new ServiceUnavailableException(
        'Bedrock is off. Set BEDROCK_ENABLED=true and configure AWS credentials, then restart client-api.',
      );
    }

    const historyDigest = buildAskAiHistoryDigest(dto.history);
    const chips = askAiContextFlags(dto.context);
    const routed = await this.route(message, historyDigest, chips);
    if ('earlyText' in routed) return routed;

    if (routed.domain === 'product_help') {
      askAiTrace('route', {
        router: 'llm',
        domain: 'product_help',
        reason: routed.reason,
        next: 'productHelpChat',
      });
      return this.productHelpChat(dto, message);
    }
    if (routed.domain === 'vendor') {
      askAiTrace('route', { router: 'llm', domain: 'vendor', reason: routed.reason, next: 'vendorChat' });
      return this.vendorChat(dto, session, message);
    }
    if (routed.domain === 'proposal') {
      askAiTrace('route', { router: 'llm', domain: 'proposal', reason: routed.reason, next: 'proposalChat' });
      return this.proposalChat(dto, session, message);
    }
    if (routed.domain === 'rfp') {
      askAiTrace('route', { router: 'llm', domain: 'rfp', reason: routed.reason, next: 'rfpChat' });
      return this.rfpChat(dto, session, message);
    }
    askAiTrace('route', {
      router: 'llm',
      domain: 'contract',
      scopeHint: routed.scopeHint,
      reason: routed.reason,
      next: 'contractAskAiChat',
    });
    return this.contractChat(dto, session, message);
  }

  private async selectedItemsText(dto: AskAiChatRequest, session: UserSession): Promise<string> {
    const blocks: string[] = [];
    for (const chip of dto.context ?? []) {
      if (chip.kind === 'contract') {
        const result = await this.contractsAskAi.list(
          { submissionId: chip.id, page: '1', pageSize: '1' },
          session,
        );
        blocks.push(formatContractDetailProse(result.items[0], 'auto'));
      } else if (chip.kind === 'rfp') {
        const result = await this.rfpsAskAi.list(
          { rfpSubmissionId: chip.id, page: '1', pageSize: '1' },
          session,
        );
        blocks.push(formatRfpDetailProse(result.items[0], 'auto'));
      } else if (chip.kind === 'proposal') {
        const result = await this.proposalsAskAi.list(
          { proposalSubmissionId: chip.id, page: '1', pageSize: '1' },
          session,
        );
        const row = result.items[0];
        blocks.push(row ? formatProposalDetailProse(packageProposalDetail(row, 'auto'), 'auto') : 'No matching proposal.');
      } else if (chip.kind === 'vendor') {
        try {
          blocks.push(formatVendorDetailProse(await this.vendorsAskAi.detail(chip.id)));
        } catch {
          blocks.push('No matching vendor.');
        }
      }
    }
    return blocks.filter(Boolean).join('\n\n');
  }

  private async route(
    message: string,
    historyDigest: ReturnType<typeof buildAskAiHistoryDigest>,
    chips: ReturnType<typeof askAiContextFlags>,
  ): Promise<AskAiDomainRoute | AskAiEarlyExit> {
    let routed: AskAiDomainRoute;
    try {
      routed = await routeAskAiDomain({ model: bedrockModel(), message, historyDigest, ...chips });
    } catch (err) {
      const infra = isAskAiInfraFailure(err);
      const historyDomain = inferAskAiDomainFromHistory(historyDigest);
      const fallbackDomain =
        (isRfpStatusReply(message) && historyDomain === 'rfp' ? 'rfp' : null) ??
        inferAskAiDomainFromText(message) ??
        historyDomain ??
        inferAskAiDomainFromContext(chips);
      if (!infra && fallbackDomain) {
        askAiTrace('route', {
          router: 'llm',
          error: err instanceof Error ? err.message : String(err),
          domain: fallbackDomain,
          next: `fallback ${fallbackDomain}`,
          reason: `router failure — ${fallbackDomain} heuristic`,
        });
        routed = {
          domain: fallbackDomain,
          scopeHint: 'all',
          clarifyPrompt: null,
          reason: `router failure — ${fallbackDomain} heuristic`,
        };
      } else {
        askAiTrace('route', {
          router: 'llm',
          error: err instanceof Error ? err.message : String(err),
          next: 'early exit',
          reason: infra ? 'service unavailable' : 'router failure',
        });
        return { earlyText: infra ? ASK_AI_SERVICE_UNAVAILABLE : ASK_AI_OFF_TOPIC };
      }
    }

    routed = applyCurrentMessageDomain(message, routed);
    if (routed.domain === 'clarify') {
      askAiTrace('route', { router: 'llm', domain: 'clarify', reason: routed.reason, next: 'early exit' });
      return { earlyText: routed.clarifyPrompt ?? ASK_AI_OFF_TOPIC };
    }
    if (routed.domain === 'proposal' && chips.hasProposalContext && asksForLinkedRfp(message)) {
      routed = { ...routed, domain: 'rfp', reason: `${routed.reason} — RFP of the selected proposal` };
    }
    if (
      routed.domain === 'contract' &&
      isRfpStatusReply(message) &&
      inferAskAiDomainFromHistory(historyDigest) === 'rfp'
    ) {
      routed = { ...routed, domain: 'rfp', reason: 'RFP status follow-up' };
    }
    if (routed.domain === 'out_of_scope') {
      askAiTrace('route', { router: 'llm', domain: 'out_of_scope', reason: routed.reason, next: 'early exit' });
      return { earlyText: ASK_AI_OFF_TOPIC };
    }
    return routed;
  }

  private contractChat(dto: AskAiChatRequest, session: UserSession, message: string): AskAiStreamResult {
    const selected = selectedContractChip(dto.context);
    return this.stream({
      domain: 'contract',
      system: `${buildContractSystemPrompt(buildContractContextBlock(dto.context))}${responseLanguageInstruction(dto.locale)}`,
      message,
      history: dto.history,
      tools: createContractTools({
        contracts: this.contractsAskAi,
        session,
        message,
        selectedContractId: selected?.id,
      }),
      maxSteps: CONTRACT_AI.maxToolSteps,
    });
  }

  private proposalChat(dto: AskAiChatRequest, session: UserSession, message: string): AskAiStreamResult {
    const sessionEmail = session.user.email?.trim() ?? '';
    return this.stream({
      domain: 'proposal',
      system: `${buildProposalSystemPrompt(buildProposalContextBlock(dto.context, sessionEmail), sessionEmail)}${responseLanguageInstruction(dto.locale)}`,
      message,
      history: dto.history,
      tools: createProposalTools({ proposals: this.proposalsAskAi, session, message }),
      maxSteps: PROPOSAL_AI.maxToolSteps,
    });
  }

  private async rfpChat(
    dto: AskAiChatRequest,
    session: UserSession,
    message: string,
  ): Promise<AskAiStreamResult> {
    let context = dto.context;
    if (!selectedRfpChip(context) && asksForLinkedRfp(message)) {
      const proposal = (context ?? []).find((c) => c.kind === 'proposal');
      if (proposal?.id) {
        const found = await this.proposalsAskAi.list(
          { proposalSubmissionId: proposal.id, page: '1', pageSize: '1' },
          session,
        );
        const row = found.items[0];
        if (row?.rfpSubmissionId) {
          context = [
            ...(context ?? []),
            { id: row.rfpSubmissionId, kind: 'rfp', label: row.rfpNumber || row.rfpName || 'RFP' },
          ];
        }
      }
    }
    const selected = selectedRfpChip(context);
    return this.stream({
      domain: 'rfp',
      system: `${buildRfpSystemPrompt(buildRfpContextBlock(context))}${responseLanguageInstruction(dto.locale)}`,
      message: rfpTurnMessage(message, context),
      history: dto.history,
      tools: createRfpTools({ rfps: this.rfpsAskAi, session, message, selectedRfpId: selected?.id }),
      maxSteps: RFP_AI.maxToolSteps,
      toolChoice: selected && !isRfpPortfolioAsk(message) ? 'required' : 'auto',
    });
  }

  private async vendorChat(
    dto: AskAiChatRequest,
    session: UserSession,
    message: string,
  ): Promise<AskAiStreamResult | AskAiEarlyExit> {
    const denied = await this.vendorsAskAi.accessDenial(session);
    if (denied) return { earlyText: denied };
    return this.stream({
      domain: 'vendor',
      system: `${buildVendorAskAiSystemPrompt(buildVendorContextBlock(dto.context))}${responseLanguageInstruction(dto.locale)}`,
      message,
      history: dto.history,
      tools: createVendorAskAiTools({
        vendors: this.vendorsAskAi,
        selectedVendorIds: selectedVendorChips(dto.context).map((chip) => chip.id),
        message,
      }),
      maxSteps: VENDOR_AI.maxToolSteps,
    });
  }

  private async productHelpChat(
    dto: AskAiChatRequest,
    message: string,
  ): Promise<AskAiStreamResult | AskAiEarlyExit> {
    askAiTrace('tool call', {
      tool: 'retrieveGuideChunks',
      input: {
        messageLen: message.length,
        topK: process.env.GUIDE_ASK_AI_TOP_K ?? 3,
        minScore: process.env.GUIDE_ASK_AI_MIN_SCORE ?? 0.75,
      },
    });
    let retrieval;
    try {
      retrieval = await retrieveGuideChunks(this.db, message);
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      askAiTrace('tool error', { tool: 'retrieveGuideChunks', error });
      askAiTrace('product_help', { error });
      if (isAskAiInfraFailure(err)) {
        throw new ServiceUnavailableException(ASK_AI_SERVICE_UNAVAILABLE);
      }
      return { earlyText: PRODUCT_HELP_NO_MATCH };
    }
    const { chunks, debug } = retrieval;
    askAiTrace('tool result', {
      tool: 'retrieveGuideChunks',
      chunkCount: chunks.length,
      modules: [...new Set(chunks.map((chunk) => chunk.moduleCode))],
      seedModuleCode: debug.seedModuleCode,
      seedScore: debug.seedScore,
      usedOthersFallback: debug.usedOthersFallback,
      noMatchReason: debug.noMatchReason,
      topK: debug.topK,
      minScore: debug.minScore,
      chunks: chunks.map((chunk) => ({
        id: chunk.id,
        moduleCode: chunk.moduleCode,
        score: Number(chunk.score.toFixed(3)),
        preview: chunk.content.slice(0, 120),
      })),
    });
    askAiTrace('product_help', {
      chunkCount: chunks.length,
      modules: [...new Set(chunks.map((chunk) => chunk.moduleCode))],
      seedModuleCode: debug.seedModuleCode,
      noMatchReason: debug.noMatchReason,
    });
    if (chunks.length === 0) return { earlyText: PRODUCT_HELP_NO_MATCH };
    return this.stream({
      domain: 'product_help',
      system: `${buildProductHelpSystemPrompt(buildProductHelpContextBlock(chunks))}${responseLanguageInstruction(dto.locale)}`,
      message,
      history: dto.history,
      tools: {},
      maxSteps: 1,
    });
  }

  private stream(opts: {
    domain: AskAiDomain;
    system: string;
    message: string;
    history?: AskAiChatRequest['history'];
    tools: Parameters<typeof streamText>[0]['tools'];
    maxSteps: number;
    toolChoice?: 'required' | 'auto';
  }): AskAiStreamResult {
    const history = (opts.history ?? [])
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .slice(-ASK_AI_HISTORY_TURNS);
    const result = streamText({
      model: bedrockModel(),
      system: opts.system,
      messages: [
        ...history.map((m) => ({ role: m.role, content: m.content })),
        { role: 'user' as const, content: opts.message },
      ],
      tools: opts.tools,
      toolChoice: opts.toolChoice,
      stopWhen: stepCountIs(opts.maxSteps),
      temperature: 0.1,
    });
    return Object.assign(result, { askAiDomain: opts.domain });
  }
}

function bedrockEnabled(): boolean {
  const flag = process.env.BEDROCK_ENABLED?.trim().toLowerCase();
  return flag === 'true' || flag === '1';
}

function bedrockModel(): LanguageModel {
  const region =
    process.env.BEDROCK_REGION?.trim() || process.env.AWS_REGION?.trim() || 'ap-southeast-2';
  const modelId =
    process.env.BEDROCK_MODEL_TOOLS?.trim() ||
    process.env.BEDROCK_MODEL_ID?.trim() ||
    process.env.BEDROCK_MODEL_ROUTER?.trim();
  if (!modelId) {
    throw new ServiceUnavailableException(
      'Set BEDROCK_MODEL_TOOLS (or BEDROCK_MODEL_ID) to your Bedrock inference profile ARN / model id.',
    );
  }
  const provider = createAmazonBedrock({
    region,
    credentialProvider: fromNodeProviderChain(),
  });
  return provider(modelId);
}
