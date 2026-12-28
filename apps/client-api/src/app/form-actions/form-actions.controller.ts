import { BadRequestException, Body, Controller, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import {
  EsignRecoveryActionRequestDto,
  EsignRecoveryActionResponseDto,
} from './dto/esign-recovery-action.dto.js';
import {
  PerformFormActionRequestDto,
  PerformFormActionResponseDto,
} from './dto/perform-form-action.dto.js';
import { EsignRecoveryService } from './esign-recovery/esign-recovery.service.js';
import { FormActionsService } from './form-actions.service.js';

/**
 * Post-submit form actions (approve / reject / refer-back / completeStep).
 *
 * Single endpoint; body.action selects the segment.
 * @route POST `/api/form-actions`
 */
@ApiTags('form-actions')
@ApiBearerAuth('bearer')
@Controller('form-actions')
export class FormActionsController {
  constructor(
    private readonly formActionsService: FormActionsService,
    private readonly esignRecovery: EsignRecoveryService,
  ) {}

  @Post()
  @ApiOperation({
    operationId: 'performFormAction',
    summary: 'Perform a form action',
    description:
      'Dispatches approve | reject | referBack | completeStep. Body is parsed in the service; extra keys are ignored.',
  })
  @ApiBody({ type: PerformFormActionRequestDto })
  @ApiOkResponse({ type: PerformFormActionResponseDto })
  act(
    @Body() body: Record<string, unknown>,
    @Session() session: UserSession,
  ): Promise<PerformFormActionResponseDto> {
    return this.formActionsService.act(body ?? {}, session);
  }

  @Post('resend-esign')
  @ApiOperation({
    operationId: 'resendEsignature',
    summary: 'Resend current e-sign link',
    description:
      'Resends the current signer link for a stuck e-sign run. Allowed for admin or current initiator.',
  })
  @ApiBody({ type: EsignRecoveryActionRequestDto })
  @ApiOkResponse({ type: EsignRecoveryActionResponseDto })
  resendEsign(
    @Body() body: { formId?: string },
    @Session() session: UserSession,
  ) {
    const formId = body?.formId?.trim();
    if (!formId) {
      throw new BadRequestException('formId is required');
    }
    return this.esignRecovery.resendEsignature(formId, session);
  }

  @Post('restart-workflow')
  @ApiOperation({
    operationId: 'restartEsignWorkflow',
    summary: 'Restart stuck e-sign workflow level',
    description:
      'Admin-only recovery action that resets the current e-sign initiated slot back to pending.',
  })
  @ApiBody({ type: EsignRecoveryActionRequestDto })
  @ApiOkResponse({ type: EsignRecoveryActionResponseDto })
  restartWorkflow(
    @Body() body: { formId?: string },
    @Session() session: UserSession,
  ) {
    const formId = body?.formId?.trim();
    if (!formId) {
      throw new BadRequestException('formId is required');
    }
    return this.esignRecovery.restartWorkflow(formId, session);
  }

  @Post('retrigger-counterparty-sign')
  @ApiOperation({
    operationId: 'retriggerCounterpartySign',
    summary: 'Retrigger final counterparty signing',
    description:
      'Requestor-only action to retrigger final countersignature when eligibility conditions are met.',
  })
  @ApiBody({ type: EsignRecoveryActionRequestDto })
  @ApiOkResponse({ type: EsignRecoveryActionResponseDto })
  retriggerCounterpartySign(
    @Body() body: { formId?: string },
    @Session() session: UserSession,
  ) {
    const formId = body?.formId?.trim();
    if (!formId) {
      throw new BadRequestException('formId is required');
    }
    return this.esignRecovery.retriggerCounterpartySign(formId, session);
  }
}
