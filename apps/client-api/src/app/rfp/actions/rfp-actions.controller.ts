import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PERMISSIONS } from '../../common/permissions.constants.js';
import { PermissionsGuard } from '../../common/permissions.guard.js';
import { RequirePermission } from '../../common/require-permission.decorator.js';
import type { PerformFormActionResponseDto } from '../../form-actions/dto/perform-form-action.dto.js';
import { RfpActionsService } from './rfp-actions.service.js';

/**
 * RFP approve / reject / referBack / completeStep.
 * @route POST `/api/rfp/actions`
 *
 * Does not share POST /api/form-actions (contract engine writes formSubmissions).
 */
@Controller('rfp')
export class RfpActionsController {
  constructor(private readonly rfpActions: RfpActionsService) {}

  @Post('actions')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.VIEW_RFP_APPROVE_LIST_TAB)
  act(
    @Body() body: Record<string, unknown>,
    @Session() session: UserSession,
  ): Promise<PerformFormActionResponseDto> {
    return this.rfpActions.act(body ?? {}, session);
  }
}
