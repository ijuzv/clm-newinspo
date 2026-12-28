import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  AllowAnonymous,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import type { SignatureBlock } from './esign.types.js';
import { EsignNestService } from './esign.nest.service.js';
import { readRequestRawBody, type RequestWithRawBody } from './esign.raw-body.js';

@Controller()
export class EsignController {
  constructor(private readonly esign: EsignNestService) {}

  @AllowAnonymous()
  @Post('esign/webhooks/:provider/:connectorId')
  async webhook(
    @Param('provider') provider: string,
    @Param('connectorId') connectorId: string,
    @Req() req: RequestWithRawBody,
  ) {
    const raw = readRequestRawBody(req);
    await this.esign.handleWebhook({
      provider,
      connectorId,
      rawBody: raw,
      headers: req.headers as Record<string, string | string[] | undefined>,
    });
    return { ok: true };
  }

  @AllowAnonymous()
  @Get('esign/done')
  done(@Res() res: Response) {
    res
      .status(200)
      .type('html')
      .send(
        '<!doctype html><html><body><p>Signing complete. You can close this window.</p></body></html>',
      );
  }

  @Get('esign/by-run/:workflowRunId')
  async byRun(
    @Param('workflowRunId', ParseUUIDPipe) workflowRunId: string,
    @Session() _session: UserSession,
  ) {
    return this.esign.getByWorkflowRunIdOrThrow(workflowRunId);
  }

  @Get('docuseal/by-run/:workflowRunId')
  async byRunLegacy(
    @Param('workflowRunId', ParseUUIDPipe) workflowRunId: string,
    @Session() _session: UserSession,
  ) {
    return this.esign.getByWorkflowRunIdOrThrow(workflowRunId);
  }

  @AllowAnonymous()
  @Get('esign/:token/open')
  async esignOpen(@Param('token') token: string, @Res() res: Response) {
    const session = await this.esign.resolveSigningSession(token);
    res.redirect(302, session.embedSrc);
  }

  @AllowAnonymous()
  @Get('esign/:token')
  async esignSession(@Param('token') token: string) {
    return this.esign.resolveSigningSession(token);
  }

  @Get('esign/by-run/:workflowRunId/history')
  async byRunHistory(
    @Param('workflowRunId', ParseUUIDPipe) workflowRunId: string,
    @Session() _session: UserSession,
  ) {
    return this.esign.getAttemptHistory(workflowRunId);
  }

  @Post('esign/by-run/:workflowRunId/resend')
  async resendAll(
    @Param('workflowRunId', ParseUUIDPipe) workflowRunId: string,
    @Session() _session: UserSession,
  ) {
    return this.esign.resendAllOutstanding(workflowRunId);
  }

  @Post('esign/by-run/:workflowRunId/level/:levelKey/resend/:role')
  async resendLevelSigner(
    @Param('workflowRunId', ParseUUIDPipe) workflowRunId: string,
    @Param('levelKey') levelKey: string,
    @Param('role') role: 'approver' | 'witness',
    @Session() _session: UserSession,
  ) {
    await this.esign.resendSignerInvite({
      workflowRunId,
      block: 'level',
      levelKey,
      role,
    });
    return { ok: true };
  }

  @Post('esign/by-run/:workflowRunId/final/resend/:role')
  async resendFinalSigner(
    @Param('workflowRunId', ParseUUIDPipe) workflowRunId: string,
    @Param('role') role: 'primary' | 'secondary',
    @Session() _session: UserSession,
  ) {
    await this.esign.resendSignerInvite({
      workflowRunId,
      block: 'final',
      levelKey: null,
      role,
    });
    return { ok: true };
  }

  @Get('esign/by-run/:workflowRunId/document/:block/:levelKey/:kind')
  async documentWithLevelKey(
    @Param('workflowRunId', ParseUUIDPipe) workflowRunId: string,
    @Param('block') block: SignatureBlock,
    @Param('levelKey') levelKey: string,
    @Param('kind') kind: 'signed' | 'auditLog',
    @Session() _session: UserSession,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (kind !== 'signed' && kind !== 'auditLog') {
      const doc = await this.esign.getDocument({
        workflowRunId,
        block,
        levelKey: null,
        kind: levelKey as 'signed' | 'auditLog',
      });
      res.setHeader('Content-Type', doc.mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${doc.fileName}"`,
      );
      return new StreamableFile(doc.content);
    }

    const doc = await this.esign.getDocument({
      workflowRunId,
      block,
      levelKey,
      kind,
    });
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${doc.fileName}"`,
    );
    return new StreamableFile(doc.content);
  }

  @Get('esign/by-run/:workflowRunId/document/:block/:kind')
  async documentFinalOrLevel(
    @Param('workflowRunId', ParseUUIDPipe) workflowRunId: string,
    @Param('block') block: SignatureBlock,
    @Param('kind') kind: 'signed' | 'auditLog',
    @Query('levelKey') levelKey: string | undefined,
    @Session() _session: UserSession,
    @Res({ passthrough: true }) res: Response,
  ) {
    const doc = await this.esign.getDocument({
      workflowRunId,
      block,
      levelKey: levelKey ?? null,
      kind,
    });
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${doc.fileName}"`,
    );
    return new StreamableFile(doc.content);
  }
}

/** @deprecated Use EsignController */
export const DocusealController = EsignController;
