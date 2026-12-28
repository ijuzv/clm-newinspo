import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PERMISSIONS } from '../../../common/permissions.constants.js';
import { PermissionsGuard } from '../../../common/permissions.guard.js';
import { RequirePermission } from '../../../common/require-permission.decorator.js';
import {
  ASK_AI_DEFAULT_PAGE_SIZE,
  ASK_AI_MAX_PAGE_SIZE,
} from './dto-to-proposal-form-ai-filters.js';
import { ListProposalsAskAiRequestDto } from './dto/list-proposals-ask-ai.request.dto.js';
import { ListProposalsAskAiResponseDto } from './dto/list-proposals-ask-ai.response.dto.js';
import { ProposalsAskAiService } from './proposals-ask-ai.service.js';

/**
 * Ask AI proposals list via reports.get_proposal_form_ai.
 * @route GET `/api/ask-ai/proposals`
 */
@ApiTags('ask-ai-proposals')
@ApiBearerAuth('bearer')
@Controller('ask-ai/proposals')
export class ProposalsAskAiController {
  constructor(private readonly askAiList: ProposalsAskAiService) {}

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.VIEW_ASK_AI_PAGE)
  @ApiOperation({
    operationId: 'listProposalsAskAi',
    summary: 'List proposals for Ask AI',
    description: [
      'Calls reports.get_proposal_form_ai (one row per distinct proposalSubmissionId).',
      `Pagination: page (default 1), pageSize (default ${ASK_AI_DEFAULT_PAGE_SIZE}, max ${ASK_AI_MAX_PAGE_SIZE}).`,
      'totalSubmissions is COUNT(DISTINCT proposalSubmissionId).',
      'Filter query params match function jsonb keys exactly; session email is injected server-side.',
      'Standalone from GET /proposals.',
    ].join(' '),
  })
  @ApiOkResponse({ type: ListProposalsAskAiResponseDto })
  list(
    @Query() query: ListProposalsAskAiRequestDto,
    @Session() session: UserSession,
  ): Promise<ListProposalsAskAiResponseDto> {
    return this.askAiList.list(query, session);
  }
}
