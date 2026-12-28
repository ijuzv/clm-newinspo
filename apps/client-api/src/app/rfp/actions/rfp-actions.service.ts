import { Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { PerformFormActionResponseDto } from '../../form-actions/dto/perform-form-action.dto.js';
import { RfpActionEngine } from './rfp-action.engine.js';

@Injectable()
export class RfpActionsService {
  constructor(private readonly engine: RfpActionEngine) {}

  act(
    body: Record<string, unknown>,
    session: UserSession,
  ): Promise<PerformFormActionResponseDto> {
    return this.engine.dispatch(body, session);
  }
}
