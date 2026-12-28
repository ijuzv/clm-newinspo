import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  Logger,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AllowAnonymous,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import {
  EsignNestService,
  readRequestRawBody,
  verifyDocusealHmacSignature,
  type DocusealCallbackEvent,
  type InitiateFinalCountersignatureInput,
  type InitiateLevelSigningInput,
  type RequestWithRawBody,
} from '@clm/esign';
import { PrismaService } from '@clm/client-database';
import { FORM_SUBMISSION_STATUS } from '@clm/workflow';
import {
  EsignCallbackWorkflowService,
  resolveEsignInitiateCallbacks,
} from './esign-callback-workflow.service.js';

/**
 * Session-gated entry points for starting/restarting e-sign runs, plus the optional
 * workflow callback receiver. Not for DocuSeal Cloud webhooks (see lib `DocusealController`).
 */
@Controller('esign')
export class EsignTriggerController {
  private readonly logger = new Logger(EsignTriggerController.name);

  constructor(
    private readonly docuseal: EsignNestService,
    private readonly callbackWorkflow: EsignCallbackWorkflowService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Starts (or updates) **approval-level** signing for a workflow run: creates a DocuSeal
   * template submission (Approver ± Witness), stores `external.submissionId` from DocuSeal,
   * mints a CLM magic link for the approver, and emits `esign.invite` to the approver email.
   *
   * Witness does **not** get an invite here; witness token + invite come after approver
   * `form.completed` webhook. Requires `callbackUrl` / `callbackSecret` for workflow callbacks.
   *
   * Production: called by workflow/contract engine. Local MVP: call manually while signed in.
   */
  @Post('initiate-level')
  async initiateLevel(
    @Body() body: InitiateLevelSigningInput,
    @Session() session: UserSession,
  ) {
    const callbacks = resolveEsignInitiateCallbacks(body);
    return this.docuseal.initiateLevelSigning({
      ...body,
      ...callbacks,
      requestorEmail: body.requestorEmail ?? session.user.email,
    });
  }

  /**
   * Starts **final countersignature** (Primary + Secondary submitters) on the same run row,
   * after approval levels are done. `mode: automatic` creates a new DocuSeal submission and
   * invites primary; `mode: manual` only records pending final signers (no DocuSeal call).
   *
   * Same template id as level signing; roles must exist on the DocuSeal template.
   */
  @Post('initiate-final')
  async initiateFinal(
    @Body() body: InitiateFinalCountersignatureInput,
    @Session() session: UserSession,
  ) {
    const submissionId = (
      body.contractSubmissionId ??
      body.workflowRunId ??
      ''
    ).trim();
    if (!submissionId) {
      throw new BadRequestException(
        'contractSubmissionId (or workflowRunId) is required',
      );
    }
    const form = await this.prisma.formSubmission.findUnique({
      where: { id: submissionId },
      select: { status: true },
    });
    if (!form) {
      throw new BadRequestException('Form submission not found');
    }
    if (form.status !== FORM_SUBMISSION_STATUS.COMPLETED) {
      throw new BadRequestException(
        'Final countersignature can only start when the form status is completed',
      );
    }

    const callbacks = resolveEsignInitiateCallbacks(body);
    return this.docuseal.initiateFinalCountersignature({
      ...body,
      ...callbacks,
      requestorEmail: body.requestorEmail ?? session.user.email,
    });
  }

  /**
   * Marks the current attempt stale and opens a new attempt number for `workflowRunId`
   * (new tokens / submissions required). Use when a run must be abandoned and restarted.
   */
  @Post('restart')
  async restart(
    @Body() body: { workflowRunId: string },
    @Session() _session: UserSession,
  ) {
    return this.docuseal.restartRun(body.workflowRunId);
  }

  /**
   * Re-sends the CLM magic-link email to whoever is next to sign (approver → witness →
   * primary → secondary). Mints a new token and notifies via `esign.invite` only — no DocuSeal API.
   * Does not check link expiry or signer status flags; safe to call when the signer lost the email.
   */
  @Post('by-run/:workflowRunId/resend-current-signer')
  async resendCurrentSigner(
    @Param('workflowRunId', ParseUUIDPipe) workflowRunId: string,
    @Session() _session: UserSession,
  ) {
    return this.docuseal.resendCurrentSignerMagicLink(workflowRunId);
  }

  /**
   * Receives **outbound** HMAC callbacks from `@clm/docuseal` after webhook processing
   * (`level.completed`, `run.completed`, `declined`, `expired`). Updates form submission
   * status and may auto-call initiate-final for Online counterparty sign.
   */
  @AllowAnonymous()
  @Post('callback')
  async receiveCallback(
    @Req() req: RequestWithRawBody,
    @Headers('x-docuseal-signature') signature: string | undefined,
  ) {
    const raw = readRequestRawBody(req);
    const secret = (
      process.env.ESIGN_CALLBACK_SECRET ??
      process.env.BETTER_AUTH_SECRET ??
      ''
    ).trim();
    if (!secret) {
      throw new UnauthorizedException('Callback receiver not configured');
    }
    if (!verifyDocusealHmacSignature(raw, signature, secret)) {
      throw new UnauthorizedException('Invalid callback signature');
    }

    const payload = JSON.parse(raw.toString('utf8')) as DocusealCallbackEvent;
    this.logger.log(
      `DocuSeal callback ${payload.event} run=${payload.workflowRunId}`,
    );
    try {
      await this.callbackWorkflow.handle(payload);
    } catch (err) {
      this.logger.error(
        `DocuSeal callback workflow failed: ${String(err)}`,
      );
    }
    return { ok: true, received: payload.event };
  }
}
