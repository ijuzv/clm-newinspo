/**
 * Ask AI contract list — reports.get_contract_form_ai(email, tabs, filters, page, pageSize, sortColumns, sortOrder).
 * Tab visibility is inside SQL. Nest only passes the session email and optional tab names.
 */

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Prisma, PrismaService } from '@clm/client-database';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { throwIfAskAiSqlPermissionDenied } from '../../ask-ai-module-access.js';
import {
  dtoToContractFormAiFilters,
  resolveAskAiPage,
  resolveAskAiSort,
  resolveAskAiTabs,
} from './dto-to-contract-form-ai-filters.js';
import type { ListContractsAskAiRequestDto } from './dto/list-contracts-ask-ai.request.dto.js';
import { packageContractRows, type ContractAskAiItem } from './package-contract-list.js';

export type ListContractsAskAiResponse = {
  totalContracts: number;
  totalRows: number;
  totalBudgetSum: number | null;
  items: ContractAskAiItem[];
};

@Injectable()
export class ContractsAskAiService {
  constructor(private readonly db: PrismaService) {}

  async list(
    query: ListContractsAskAiRequestDto,
    session: UserSession,
  ): Promise<ListContractsAskAiResponse> {
    const email = session.user.email?.trim();
    if (!email) {
      throw new ForbiddenException('Ask AI contract list requires a signed-in user email');
    }

    const filters = dtoToContractFormAiFilters(query);
    const tabs = resolveAskAiTabs(query.tabTypes);
    const sort = resolveAskAiSort(query);
    const { page, pageSize } = resolveAskAiPage(query);
    const filtersJson = JSON.stringify(filters);
    const tabArg = tabs?.length
      ? Prisma.sql`ARRAY[${Prisma.join(tabs)}]::text[]`
      : Prisma.sql`NULL::text[]`;
    const sortArg = sort.columns?.length
      ? Prisma.sql`ARRAY[${Prisma.join(sort.columns)}]::text[]`
      : Prisma.sql`NULL::text[]`;

    let rows: Record<string, unknown>[];
    try {
      // Cast numeric totalBudgetSum → float8 so Prisma returns a JS number (Decimal → 0 bug).
      rows = await this.db.$queryRaw<Record<string, unknown>[]>(Prisma.sql`
        SELECT
          r.*,
          (r."totalBudgetSum")::double precision AS "totalBudgetSumJs"
        FROM reports.get_contract_form_ai(
          ${email}::text,
          ${tabArg},
          ${filtersJson}::jsonb,
          ${page}::int,
          ${pageSize}::int,
          ${sortArg},
          ${sort.order}::text
        ) AS r
      `);
    } catch (err) {
      throwIfAskAiSqlPermissionDenied(err, 'contract');
      const msg = err instanceof Error ? err.message : String(err);
      if (/Invalid filter column|Invalid tab type|Invalid sort column|p_sort_order|Page /i.test(msg)) {
        throw new BadRequestException(msg);
      }
      if (/p_email is required/i.test(msg)) {
        throw new ForbiddenException(msg);
      }
      throw err;
    }

    const packed = packageContractRows(rows, filters);
    return {
      totalContracts: packed.totalContracts,
      totalRows: packed.totalContracts,
      totalBudgetSum: packed.totalBudgetSum,
      items: packed.items,
    };
  }

  /** Chip ids from the repository are contract ids. The SQL filter is the submission id. */
  async resolveSubmissionId(id?: string): Promise<string | undefined> {
    const raw = id?.trim();
    if (!raw) return undefined;
    const submission = await this.db.formSubmission.findFirst({
      where: { id: raw, isActive: true },
      select: { id: true },
    });
    if (submission) return submission.id;
    const repo = await this.db.contractDetails.findFirst({
      where: { id: raw, isActive: true },
      select: { submissionRefId: true },
    });
    return repo?.submissionRefId ?? raw;
  }
}
