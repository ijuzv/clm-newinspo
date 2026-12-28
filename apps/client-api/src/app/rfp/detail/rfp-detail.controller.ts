import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import type { Response } from 'express';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import type {
  GetEvaluationComparisonResponseDto,
  GetRfpFormDetailResponseDto,
  GetRfpProposalDetailResponseDto,
} from './dto/index.js';
import { RFP_TAB_TYPE_API_QUERY } from './constants/tab-types.js';
import { RfpDetailService } from './rfp-detail.service.js';
import { RfpProposalDetailService } from './rfp-proposal-detail.service.js';

/**
 * RFP detail with tab-scoped access and action flags.
 * @route GET `/api/rfp/:id/detail?tabType=`
 * @route GET `/api/rfp/:id/attachments.zip?tabType=`
 * @route GET `/api/rfp/:id/evaluation-comparison?tabType=`
 * @route GET `/api/rfp/:rfpId/proposals/:proposalId/detail?tabType=`
 */
@Controller('rfp')
export class RfpDetailController {
  constructor(
    private readonly rfpDetail: RfpDetailService,
    private readonly rfpProposalDetail: RfpProposalDetailService,
  ) {}

  @Get(':rfpId/proposals/:proposalId/detail')
  @ApiQuery(RFP_TAB_TYPE_API_QUERY)
  getProposalDetail(
    @Param('rfpId', ParseUUIDPipe) rfpId: string,
    @Param('proposalId', ParseUUIDPipe) proposalId: string,
    @Query('tabType') tabType: string | undefined,
    @Session() session: UserSession,
  ): Promise<GetRfpProposalDetailResponseDto> {
    return this.rfpProposalDetail.getById(rfpId, proposalId, tabType, session);
  }

  @Get(':id/evaluation-comparison')
  @ApiQuery(RFP_TAB_TYPE_API_QUERY)
  getEvaluationComparison(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('tabType') tabType: string | undefined,
    @Session() session: UserSession,
  ): Promise<GetEvaluationComparisonResponseDto> {
    return this.rfpDetail.getEvaluationComparison(id, tabType, session);
  }

  @Get(':id/detail')
  @ApiQuery(RFP_TAB_TYPE_API_QUERY)
  getById(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('tabType') tabType: string | undefined,
    @Session() session: UserSession,
  ): Promise<GetRfpFormDetailResponseDto> {
    return this.rfpDetail.getById(id, tabType, session);
  }

  @Get(':id/attachments.zip')
  @ApiQuery(RFP_TAB_TYPE_API_QUERY)
  async downloadAttachmentsZip(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('tabType') tabType: string | undefined,
    @Session() session: UserSession,
    @Res({ passthrough: true }) res: Response,
  ) {
    const zip = await this.rfpDetail.createAttachmentsZip(id, tabType, session);
    const encoded = encodeURIComponent(zip.fileName);
    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${zip.fileName.replace(/"/g, '')}"; filename*=UTF-8''${encoded}`,
    });
    return new StreamableFile(zip.stream);
  }
}
