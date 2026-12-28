/**
 * Ask AI RFP list — reports.get_rfp_form_ai(email, tabs, filters, page, pageSize, sortColumns, sortOrder).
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
  dtoToRfpFormAiFilters,
  resolveAskAiPage,
  resolveAskAiSort,
  resolveAskAiTabs,
} from './dto-to-rfp-form-ai-filters.js';
import type { ListRfpsAskAiRequestDto } from './dto/list-rfps-ask-ai.request.dto.js';
import { packageRfpRows, type RfpAskAiItem } from './package-rfp-list.js';

export type ListRfpsAskAiResponse = {
  totalRfps: number;
  totalRows: number;
  totalBudgetSum: number | null;
  items: RfpAskAiItem[];
};

@Injectable()
export class RfpsAskAiService {
  constructor(private readonly db: PrismaService) {}

  async list(
    query: ListRfpsAskAiRequestDto,
    session: UserSession,
  ): Promise<ListRfpsAskAiResponse> {
    const email = session.user.email?.trim();
    if (!email) {
      throw new ForbiddenException('Ask AI RFP list requires a signed-in user email');
    }

    const filters = dtoToRfpFormAiFilters(query);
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
        FROM reports.get_rfp_form_ai(
          ${email}::varchar,
          ${tabArg},
          ${filtersJson}::jsonb,
          ${page}::int,
          ${pageSize}::int,
          ${sortArg},
          ${sort.order}::text
        ) AS r
      `);
    } catch (err) {
      throwIfAskAiSqlPermissionDenied(err, 'rfp');
      const msg = err instanceof Error ? err.message : String(err);
      if (/Invalid filter column|Invalid tab type|Invalid sort column|p_sort_order|Page /i.test(msg)) {
        throw new BadRequestException(msg);
      }
      if (/p_email is required/i.test(msg)) {
        throw new ForbiddenException(msg);
      }
      throw err;
    }

    const packed = packageRfpRows(rows, filters);
    return {
      totalRfps: packed.totalRfps,
      totalRows: packed.totalRfps,
      totalBudgetSum: packed.totalBudgetSum,
      items: packed.items,
    };
  }
}
