/**
 * Ask AI proposals list — reports.get_proposal_form_ai(email, filters, page, pageSize, sortColumns, sortOrder).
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
  dtoToProposalFormAiFilters,
  resolveAskAiPage,
  resolveAskAiSort,
} from './dto-to-proposal-form-ai-filters.js';
import type { ListProposalsAskAiRequestDto } from './dto/list-proposals-ask-ai.request.dto.js';
import type { ListProposalsAskAiResponseDto } from './dto/list-proposals-ask-ai.response.dto.js';
import { packageProposalRows } from './package-proposal-list.js';

type ViewRowRaw = Record<string, unknown>;

@Injectable()
export class ProposalsAskAiService {
  constructor(private readonly db: PrismaService) {}

  async list(
    query: ListProposalsAskAiRequestDto,
    session: UserSession,
  ): Promise<ListProposalsAskAiResponseDto> {
    const email = session.user.email?.trim();
    if (!email) {
      throw new ForbiddenException('Ask AI proposals list requires a signed-in user email');
    }

    const filters = dtoToProposalFormAiFilters(query);
    // ponytail: SQL has no rfpSubmissionId filter; map chip id → rfpNumber for ILIKE.
    await this.applyRfpSubmissionIdAsNumber(query.rfpSubmissionId, filters);

    const sort = resolveAskAiSort(query);
    const { page, pageSize } = resolveAskAiPage(query);
    const filtersJson = JSON.stringify(filters);
    const sortArg = sort.columns?.length
      ? Prisma.sql`ARRAY[${Prisma.join(sort.columns)}]::text[]`
      : Prisma.sql`NULL::text[]`;

    let rows: ViewRowRaw[];
    try {
      rows = await this.db.$queryRaw<ViewRowRaw[]>(Prisma.sql`
        SELECT *
        FROM reports.get_proposal_form_ai(
          ${email}::text,
          ${filtersJson}::jsonb,
          ${page}::int,
          ${pageSize}::int,
          ${sortArg},
          ${sort.order}::text
        )
      `);
    } catch (err) {
      throwIfAskAiSqlPermissionDenied(err, 'proposal');
      const msg = err instanceof Error ? err.message : String(err);
      if (/Invalid filter column|Invalid sort column|p_sort_order|Page /i.test(msg)) {
        throw new BadRequestException(msg);
      }
      if (/p_email is required/i.test(msg)) {
        throw new ForbiddenException(msg);
      }
      throw err;
    }

    const packed = packageProposalRows(rows, filters);
    return {
      totalRows: packed.totalSubmissions,
      totalSubmissions: packed.totalSubmissions,
      items: packed.items,
    };
  }

  private async applyRfpSubmissionIdAsNumber(
    rfpSubmissionId: string | undefined,
    filters: Record<string, unknown>,
  ): Promise<void> {
    const id = rfpSubmissionId?.trim();
    if (!id || filters.rfpNumber) return;
    const rfp = await this.db.rfpSubmissions.findFirst({
      where: { id },
      select: { rfpNumber: true },
    });
    const number = rfp?.rfpNumber?.trim();
    if (number) filters.rfpNumber = number;
  }
}
