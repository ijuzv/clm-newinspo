import { Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { FormActionEngine } from './form-action-engine/form-action.engine.js';
import type { PerformFormActionResponseDto } from './dto/perform-form-action.dto.js';

/**
 * Facade for POST /api/form-actions.
 * High-level v1 — refine with product feedback.
 */
@Injectable()
export class FormActionsService {
  constructor(private readonly engine: FormActionEngine) {}

  act(
    body: Record<string, unknown>,
    session: UserSession,
  ): Promise<PerformFormActionResponseDto> {
    return this.engine.dispatch(body, session);
  }
}
