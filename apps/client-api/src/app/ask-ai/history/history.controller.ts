import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PermissionsGuard } from '../../common/permissions.guard.js';
import { PERMISSIONS } from '../../common/permissions.constants.js';
import { RequirePermission } from '../../common/require-permission.decorator.js';
import { AskAiHistoryService } from './history.service.js';

@Controller('ai/history')
@UseGuards(PermissionsGuard)
export class AskAiHistoryController {
  constructor(private readonly history: AskAiHistoryService) {}

  @Get('threads')
  @RequirePermission(PERMISSIONS.VIEW_ASK_AI_PAGE)
  list(@Session() session: UserSession, @Query('archived') archived?: string) {
    return this.history.listThreads(session, {
      archived: archived === '1' || archived === 'true',
    });
  }

  @Post('threads')
  @RequirePermission(PERMISSIONS.VIEW_ASK_AI_PAGE)
  create(@Session() session: UserSession, @Body() body: { title?: string }) {
    return this.history.createThread(session, body?.title);
  }

  @Get('threads/:id')
  @RequirePermission(PERMISSIONS.VIEW_ASK_AI_PAGE)
  get(@Session() session: UserSession, @Param('id') id: string) {
    return this.history.getThread(session, id);
  }

  @Patch('threads/:id')
  @RequirePermission(PERMISSIONS.VIEW_ASK_AI_PAGE)
  patch(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() body: { title?: string; isPinned?: boolean; isArchived?: boolean },
  ) {
    return this.history.patchThread(session, id, body);
  }

  @Delete('threads/:id')
  @RequirePermission(PERMISSIONS.VIEW_ASK_AI_PAGE)
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.history.softDeleteThread(session, id);
  }

  @Post('clear')
  @RequirePermission(PERMISSIONS.VIEW_ASK_AI_PAGE)
  clear(@Session() session: UserSession) {
    return this.history.clearHistory(session);
  }

  @Post('threads/:id/messages')
  @RequirePermission(PERMISSIONS.VIEW_ASK_AI_PAGE)
  append(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body()
    body: {
      requestJson: Record<string, unknown>;
      responseJson?: Record<string, unknown> | null;
      inputTokens?: number | null;
      outputTokens?: number | null;
      totalTokens?: number | null;
      provider?: string | null;
      modelName?: string | null;
      responseTimeMs?: number | null;
      messageStatus?: 'processing' | 'completed' | 'failed' | 'cancelled';
    },
  ) {
    return this.history.appendMessage(session, id, body);
  }
}
