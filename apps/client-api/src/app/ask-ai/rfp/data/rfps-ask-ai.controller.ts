import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PERMISSIONS } from '../../../common/permissions.constants.js';
import { PermissionsGuard } from '../../../common/permissions.guard.js';
import { RequirePermission } from '../../../common/require-permission.decorator.js';
import {
  ASK_AI_DEFAULT_PAGE_SIZE,
  ASK_AI_MAX_PAGE_SIZE,
} from './dto-to-rfp-form-ai-filters.js';
import type { ListRfpsAskAiRequestDto } from './dto/list-rfps-ask-ai.request.dto.js';
import { RfpsAskAiService } from './rfps-ask-ai.service.js';

/**
 * Ask AI RFP list via reports.get_rfp_form_ai.
 * @route GET `/api/ask-ai/rfps`
 */
@ApiTags('ask-ai-rfps')
@ApiBearerAuth('bearer')
@Controller('ask-ai/rfps')
export class RfpsAskAiController {
  constructor(private readonly askAiList: RfpsAskAiService) {}

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.VIEW_ASK_AI_PAGE)
  @ApiOperation({
    operationId: 'listRfpsAskAi',
    summary: 'List RFPs for Ask AI',
    description: [
      'Calls reports.get_rfp_form_ai. Session email is injected server-side.',
      'tabTypes omitted → SQL uses every tab that email may see.',
      `page default 1, pageSize default ${ASK_AI_DEFAULT_PAGE_SIZE}, max ${ASK_AI_MAX_PAGE_SIZE}.`,
      'totalRfps is the function totalRowCount (distinct RFPs). Items are one per RFP.',
    ].join(' '),
  })
  list(
    @Query() query: ListRfpsAskAiRequestDto,
    @Session() session: UserSession,
  ) {
    return this.askAiList.list(query, session);
  }
}
