import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { EsignNestService } from '@clm/esign';
import { EsignCallbackWorkflowService } from './esign-callback-workflow.service.js';

/**
 * Wires DocuSeal webhook post-processing to in-process workflow callbacks
 * (form status, initiate-final) so we don't depend on HTTP loopback to /docuseal/callback.
 */
@Injectable()
export class EsignWorkflowCallbackRegistrar implements OnModuleInit {
  private readonly logger = new Logger(EsignWorkflowCallbackRegistrar.name);

  constructor(
    private readonly docuseal: EsignNestService,
    private readonly workflow: EsignCallbackWorkflowService,
  ) {}

  onModuleInit(): void {
    this.docuseal.setWorkflowEventHandler(async (event) => {
      this.logger.log(
        `in-process workflow event ${event.event} run=${event.workflowRunId}`,
      );
      await this.workflow.handle(event);
    });
  }
}
