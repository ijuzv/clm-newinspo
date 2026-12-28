import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PERMISSIONS } from '../../../common/permissions.constants.js';
import { PermissionsGuard } from '../../../common/permissions.guard.js';
import { RequirePermission } from '../../../common/require-permission.decorator.js';
import {
  ASK_AI_DEFAULT_PAGE_SIZE,
  ASK_AI_MAX_PAGE_SIZE,
} from './dto-to-contract-form-ai-filters.js';
import type { ListContractsAskAiRequestDto } from './dto/list-contracts-ask-ai.request.dto.js';
import { ContractsAskAiService } from './contracts-ask-ai.service.js';

/**
 * Ask AI contract list via reports.get_contract_form_ai.
 * @route GET `/api/ask-ai/contracts`
 */
@ApiTags('ask-ai-contracts')
@ApiBearerAuth('bearer')
@Controller('ask-ai/contracts')
export class ContractsAskAiController {
  constructor(private readonly askAiList: ContractsAskAiService) {}

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.VIEW_ASK_AI_PAGE)
  @ApiOperation({
    operationId: 'listContractsAskAi',
    summary: 'List contracts for Ask AI',
    description: [
      'Calls reports.get_contract_form_ai. Session email is injected server-side.',
      'tabTypes omitted → SQL uses every tab that email may see.',
      `page default 1, pageSize default ${ASK_AI_DEFAULT_PAGE_SIZE}, max ${ASK_AI_MAX_PAGE_SIZE}.`,
      'totalContracts is the function totalRowCount (distinct requests). Items are one per request.',
    ].join(' '),
  })
  list(
    @Query() query: ListContractsAskAiRequestDto,
    @Session() session: UserSession,
  ) {
    return this.askAiList.list(query, session);
  }
}
