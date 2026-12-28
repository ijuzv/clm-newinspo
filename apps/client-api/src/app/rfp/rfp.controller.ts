import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { PermissionsGuard } from '../common/permissions.guard.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import {
  CancelRfpRequestDto,
  type CancelRfpResponseDto,
  ExtendRfpDeadlineRequestDto,
  type ExtendRfpDeadlineResponseDto,
  InviteRfpVendorsRequestDto,
  type InviteRfpVendorsResponseDto,
  StartRfpEvaluationRequestDto,
  type StartRfpEvaluationResponseDto,
  EscalateFinalAwardRequestDto,
  type EscalateFinalAwardResponseDto,
  GetRfpFormResponseDto,
  ListProposalClarificationsResponseDto,
  ListRfpClarificationsResponseDto,
  ListRfpFormsRequestDto,
  ListRfpFormsResponseDto,
  RfpClarificationListItemDto,
  RespondRfpClarificationRequestDto,
  type RespondRfpClarificationResponseDto,
  RespondProposalClarificationBatchRequestDto,
  type RespondProposalClarificationsBatchResponseDto,
  SaveRfpFormRequestDto,
  SaveRfpFormResponseDto,
} from './dto/index.js';
import { RFP_TAB_TYPE_API_QUERY } from './detail/constants/tab-types.js';
import { RfpCancelService } from './cancel/rfp-cancel.service.js';
import { RfpService } from './rfp.service.js';

/**
 * RFP draft / submit / list / get.
 * Global prefix is `api`, so routes are under `/api/rfp`.
 */
@Controller('rfp')
export class RfpController {
  constructor(
    private readonly rfp: RfpService,
    private readonly rfpCancel: RfpCancelService,
  ) {}

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.VIEW_RFP_PAGE)
  list(
    @Query() query: ListRfpFormsRequestDto,
    @Session() session: UserSession,
  ): Promise<ListRfpFormsResponseDto> {
    return this.rfp.list(query, session);
  }

  @Post('draft')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.ADD_RFP_PAGE)
  createDraft(
    @Body() dto: SaveRfpFormRequestDto,
    @Session() session: UserSession,
  ): Promise<SaveRfpFormResponseDto> {
    return this.rfp.createDraft(dto, session);
  }

  @Put(':id/draft')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.ADD_RFP_PAGE)
  updateDraft(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveRfpFormRequestDto,
    @Session() session: UserSession,
  ): Promise<SaveRfpFormResponseDto> {
    return this.rfp.updateDraft(id, dto, session);
  }

  @Post(':id/submit')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.ADD_RFP_PAGE)
  submitDraft(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveRfpFormRequestDto,
    @Session() session: UserSession,
  ): Promise<SaveRfpFormResponseDto> {
    return this.rfp.submitDraft(id, dto, session);
  }

  @Post()
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.ADD_RFP_PAGE)
  submit(
    @Body() dto: SaveRfpFormRequestDto,
    @Session() session: UserSession,
  ): Promise<SaveRfpFormResponseDto> {
    return this.rfp.submit(dto, session);
  }

  @Put(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.ADD_RFP_PAGE)
  updateInReferback(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveRfpFormRequestDto,
    @Session() session: UserSession,
  ): Promise<SaveRfpFormResponseDto> {
    return this.rfp.updateInReferback(id, dto, session);
  }

  @Post(':id/cancel')
  @UseGuards(PermissionsGuard)
  @RequirePermission(
    [
      PERMISSIONS.VIEW_RFP_MY_REQUEST_TAB,
      PERMISSIONS.VIEW_RFP_APPROVE_LIST_TAB,
    ],
    'any',
  )
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelRfpRequestDto,
    @Session() session: UserSession,
  ): Promise<CancelRfpResponseDto> {
    return this.rfpCancel.cancel(id, dto ?? {}, session);
  }

  @Post(':id/extend-deadline')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.ADD_RFP_PAGE)
  extendDeadline(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExtendRfpDeadlineRequestDto,
    @Session() session: UserSession,
  ): Promise<ExtendRfpDeadlineResponseDto> {
    return this.rfp.extendDeadline(id, dto, session);
  }

  @Post(':id/invite-vendors')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.ADD_RFP_PAGE)
  inviteVendors(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InviteRfpVendorsRequestDto,
    @Session() session: UserSession,
  ): Promise<InviteRfpVendorsResponseDto> {
    return this.rfp.inviteVendors(id, dto ?? {}, session);
  }

  /** Requestor early-start evaluation (before deadline cron). Empty body OK. */
  @Post(':id/start-evaluation')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.ADD_RFP_PAGE)
  startEvaluation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StartRfpEvaluationRequestDto,
    @Session() session: UserSession,
  ): Promise<StartRfpEvaluationResponseDto> {
    return this.rfp.startEvaluation(id, dto ?? {}, session);
  }

  @Post(':id/escalate-final-award')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.VIEW_RFP_APPROVE_LIST_TAB)
  escalateFinalAward(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EscalateFinalAwardRequestDto,
    @Session() session: UserSession,
  ): Promise<EscalateFinalAwardResponseDto> {
    return this.rfp.escalateFinalAward(id, dto ?? {}, session);
  }

  @Post(':id/clarifications')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST)
  raiseClarification(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RespondRfpClarificationRequestDto,
    @Session() session: UserSession,
  ): Promise<RfpClarificationListItemDto> {
    return this.rfp.raiseClarification(id, dto, session);
  }

  @Get(':id/clarifications')
  @UseGuards(PermissionsGuard)
  @RequirePermission(
    [PERMISSIONS.VIEW_RFP_PAGE, PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST],
    'any',
  )
  listClarifications(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('vendorId') vendorId?: string,
  ): Promise<ListRfpClarificationsResponseDto> {
    return this.rfp.listClarifications(id, vendorId);
  }

  @Get(':id/proposal-clarifications')
  @UseGuards(PermissionsGuard)
  @RequirePermission(
    [PERMISSIONS.VIEW_RFP_PAGE, PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST],
    'any',
  )
  listRfpProposalClarifications(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ListProposalClarificationsResponseDto> {
    return this.rfp.listRfpProposalClarifications(id);
  }

  @Put(':id/clarifications/:clarificationId/respond')
  @UseGuards(PermissionsGuard)
  @RequirePermission(
    [PERMISSIONS.VIEW_RFP_PAGE, PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST],
    'any',
  )
  respondToClarification(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('clarificationId', ParseUUIDPipe) clarificationId: string,
    @Body() dto: RespondRfpClarificationRequestDto,
    @Session() session: UserSession,
  ): Promise<RespondRfpClarificationResponseDto> {
    return this.rfp.respondToClarification(id, clarificationId, dto, session);
  }

  @Get(':id/proposals/:proposalId/clarifications')
  @ApiQuery(RFP_TAB_TYPE_API_QUERY)
  @UseGuards(PermissionsGuard)
  @RequirePermission(
    [
      PERMISSIONS.VIEW_RFP_MY_REQUEST_TAB,
      PERMISSIONS.VIEW_RFP_TEAM_REQUEST_TAB,
      PERMISSIONS.VIEW_RFP_APPROVE_LIST_TAB,
      PERMISSIONS.VIEW_RFP_APPROVED_LIST_TAB,
      PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST,
    ],
    'any',
  )
  listProposalClarifications(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('proposalId', ParseUUIDPipe) proposalId: string,
    @Query('tabType') tabType: string | undefined,
    @Session() session: UserSession,
  ): Promise<ListProposalClarificationsResponseDto> {
    return this.rfp.listProposalClarifications(id, proposalId, session, tabType);
  }

  @Post(':id/proposals/:proposalId/clarifications/respond-batch')
  @UseGuards(PermissionsGuard)
  @RequirePermission(
    [
      PERMISSIONS.VIEW_PROPOSAL_INTERNAL_INSIGHTS,
      PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST,
    ],
    'any',
  )
  respondToProposalClarificationsBatch(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('proposalId', ParseUUIDPipe) proposalId: string,
    @Body() dto: RespondProposalClarificationBatchRequestDto,
    @Session() session: UserSession,
  ): Promise<RespondProposalClarificationsBatchResponseDto> {
    return this.rfp.respondToProposalClarificationsBatch(
      id,
      proposalId,
      dto,
      session,
    );
  }

  @Get(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.VIEW_RFP_PAGE)
  getById(
    @Param('id', ParseUUIDPipe) id: string,
    @Session() session: UserSession,
  ): Promise<GetRfpFormResponseDto> {
    return this.rfp.getById(id, session);
  }

  @Get(':id/history')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.VIEW_RFP_PAGE)
  getHistory(
    @Param('id', ParseUUIDPipe) id: string,
    @Session() session: UserSession,
  ) {
    return this.rfp.getHistory(session.user.id, id);
  }

  @Get(':id/vendors/:vendorId/history')
  @UseGuards(PermissionsGuard)
  @RequirePermission(
    [
      PERMISSIONS.VIEW_RFP_PAGE,
      PERMISSIONS.VIEW_RFP_APPROVE_LIST_TAB,
      PERMISSIONS.VIEW_PROPOSALS_PAGE,
      PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST,
      PERMISSIONS.VIEW_PROPOSAL_INTERNAL_INSIGHTS,
    ],
    'any',
  )
  getVendorProposalHistory(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('vendorId', ParseUUIDPipe) vendorId: string,
    @Session() session: UserSession,
  ) {
    return this.rfp.getVendorProposalHistory(id, vendorId, session);
  }
}
