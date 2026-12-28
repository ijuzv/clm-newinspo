import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PrismaService } from '@clm/client-database';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { PermissionsGuard } from '../common/permissions.guard.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import { resolveActorProfileId } from '../user-management/common/actor.js';
import {
  CreateProposalRequestDto,
  DeclineProposalInvitationDto,
  SaveProposalRequestDto,
  WithdrawProposalDto,
} from './dto/proposals.dto.js';
import { ProposalsService } from './proposals.service.js';
import { parseProposalListPaging } from './proposal-list-page.js';

@Controller('proposals')
@UseGuards(PermissionsGuard)
export class ProposalsController {
  constructor(
    private readonly proposals: ProposalsService,
    private readonly db: PrismaService,
  ) {}

  @Get()
  @RequirePermission(
    [
      PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST,
      PERMISSIONS.VIEW_PROPOSAL_INTERNAL_INSIGHTS,
    ],
    'any',
  )
  async list(
    @Session() session: UserSession,
    @Query('rfpSubmissionId') rfpSubmissionId?: string,
    @Query('invited') invited?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    const invitedOnly = ['true', '1', 'yes'].includes(
      invited?.trim().toLowerCase() ?? '',
    );
    return this.proposals.list(
      actorId,
      rfpSubmissionId,
      invitedOnly,
      parseProposalListPaging({ page, pageSize, status, search }),
    );
  }

  @Get('rfp/:rfpSubmissionId/open')
  @RequirePermission(PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST)
  async openVendorRfp(
    @Session() session: UserSession,
    @Param('rfpSubmissionId') rfpSubmissionId: string,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.proposals.openVendorRfp(actorId, rfpSubmissionId);
  }

  @Post('rfp/:rfpSubmissionId/decline')
  @RequirePermission(PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST)
  async declineInvitation(
    @Session() session: UserSession,
    @Param('rfpSubmissionId') rfpSubmissionId: string,
    @Body() dto: DeclineProposalInvitationDto,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.proposals.declineInvitation(
      actorId,
      rfpSubmissionId,
      dto.reason,
    );
  }

  @Post(':id/withdraw')
  @RequirePermission(PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST)
  async withdraw(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: WithdrawProposalDto,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.proposals.withdraw(actorId, id, dto.reason);
  }

  @Get(':id')
  @RequirePermission(
    [
      PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST,
      PERMISSIONS.VIEW_PROPOSAL_INTERNAL_INSIGHTS,
    ],
    'any',
  )
  async getById(@Session() session: UserSession, @Param('id') id: string) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.proposals.getById(actorId, id);
  }

  @Get(':id/attachments.zip')
  @RequirePermission(
    [
      PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST,
      PERMISSIONS.VIEW_PROPOSAL_INTERNAL_INSIGHTS,
    ],
    'any',
  )
  async downloadAttachmentsZip(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    const zip = await this.proposals.createAttachmentsZip(actorId, id);
    const encoded = encodeURIComponent(zip.fileName);
    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${zip.fileName.replace(/"/g, '')}"; filename*=UTF-8''${encoded}`,
    });
    return new StreamableFile(zip.stream);
  }

  @Post()
  @RequirePermission(PERMISSIONS.CREATE_PROPOSAL_SUBMISSION)
  async create(
    @Session() session: UserSession,
    @Body() dto: CreateProposalRequestDto,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.proposals.create(actorId, dto);
  }

  @Put(':id')
  @RequirePermission(
    [
      PERMISSIONS.EDIT_PROPOSAL_SUBMISSION,
      PERMISSIONS.SUBMIT_PROPOSAL_SUBMISSION,
    ],
    'any',
  )
  async save(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SaveProposalRequestDto,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.proposals.save(actorId, id, dto);
  }

  @Put(':id/resubmit')
  @RequirePermission(
    [
      PERMISSIONS.EDIT_PROPOSAL_SUBMISSION,
      PERMISSIONS.SUBMIT_PROPOSAL_SUBMISSION,
    ],
    'any',
  )
  async resubmit(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SaveProposalRequestDto,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.proposals.resubmit(actorId, id, dto);
  }

  @Post(':id/mark-viewed')
  @RequirePermission(PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST)
  async markAsViewed(
    @Session() session: UserSession,
    @Param('id') proposalId: string,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.proposals.markProposalAsViewed(actorId, proposalId);
  }

  @Get(':id/history')
  @RequirePermission(
    [
      PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST,
      PERMISSIONS.VIEW_PROPOSAL_INTERNAL_INSIGHTS,
    ],
    'any',
  )
  async getHistory(
    @Session() session: UserSession,
    @Param('id') proposalId: string,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.proposals.getHistory(actorId, proposalId);
  }
}
