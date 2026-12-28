import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { PermissionsGuard } from '../common/permissions.guard.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import { ProposalEvaluationActionsService } from './proposal-evaluation-actions.service.js';

/**
 * Proposal evaluation workflow (Recommend / Award / etc.).
 * Does not share POST /api/rfp/actions (RFP publish engine).
 *
 * @route POST `/api/proposal-evaluation/rfps/:rfpId/actions`
 */
@Controller('proposal-evaluation')
export class ProposalEvaluationController {
  constructor(private readonly actions: ProposalEvaluationActionsService) {}

  @Post('rfps/:rfpId/actions')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.VIEW_RFP_APPROVE_LIST_TAB)
  act(
    @Param('rfpId') rfpId: string,
    @Body() body: Record<string, unknown>,
    @Session() session: UserSession,
  ) {
    return this.actions.act(rfpId, body ?? {}, session);
  }
}
