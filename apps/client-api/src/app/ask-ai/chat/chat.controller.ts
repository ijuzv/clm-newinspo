import { Body, Controller, Logger, Post, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PermissionsGuard } from '../../common/permissions.guard.js';
import { PERMISSIONS } from '../../common/permissions.constants.js';
import { RequirePermission } from '../../common/require-permission.decorator.js';
import {
  AskAiChatService,
  askAiTrace,
  llmResponseMeta,
  runAskAiTurn,
  setAskAiTraceSink,
  summarizeToolOutput,
  type AskAiChatRequest,
} from './chat.service.js';
import { composeAskAiAnswer, explainAskAiError, finishAskAiText, pickToolVisual, toolStatusLabel } from './chat-policy.js';

@Controller('ai')
@UseGuards(PermissionsGuard)
export class AskAiChatController {
  private readonly logger = new Logger(AskAiChatController.name);

  constructor(private readonly chat: AskAiChatService) {}

  /** SSE: status, replace, chunk, trace, visual, done, error. POST /api/ai/chat */
  @Post('chat')
  @RequirePermission(PERMISSIONS.VIEW_ASK_AI_PAGE)
  chatStream(
    @Body() body: AskAiChatRequest,
    @Session() session: UserSession,
    @Res() res: Response,
  ) {
    return runAskAiTurn(() => this.handle(body, session, res));
  }

  private async handle(body: AskAiChatRequest, session: UserSession, res: Response) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const send = (event: string, data: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    setAskAiTraceSink((stage, entry) => send('trace', { stage, ...entry }));
    askAiTrace('question', {
      messageLen: (body.message ?? '').length,
      contextKinds: (body.context ?? []).map((c) => c.kind),
      historyTurns: body.history?.length ?? 0,
    });

    try {
      const result = await this.chat.chat(body, session);
      if ('earlyText' in result) {
        this.writeText(send, finishAskAiText(result.earlyText));
        send('done', {});
        return;
      }

      for await (const part of result.fullStream) {
        if (part.type === 'tool-call' && part.toolName) {
          askAiTrace('tool call', { tool: part.toolName, input: part.input });
          send('status', toolStatusLabel(part.toolName, body.locale));
        }
        if (part.type === 'tool-result') {
          askAiTrace('tool result', { tool: part.toolName, ...summarizeToolOutput(part.output) });
        }
        if (part.type === 'tool-error') {
          askAiTrace('tool error', {
            tool: part.toolName,
            error: part.error instanceof Error ? part.error.message : String(part.error),
          });
        }
        if (part.type === 'error') {
          throw part.error instanceof Error
            ? part.error
            : new Error(String(part.error ?? 'Ask AI stream error'));
        }
      }

      const steps = await result.steps;
      askAiTrace('intent', { domain: result.askAiDomain, intent: result.askAiDomain });
      const earliest = result.askAiDomain !== 'proposal';
      const visual = pickToolVisual(steps, earliest);
      if (visual) send('visual', visual);
      this.writeText(send, composeAskAiAnswer(steps, earliest));
      try {
        const [raw, finalStep] = await Promise.all([result.usage, result.finalStep]);
        const meta = llmResponseMeta(finalStep);
        send('done', {
          ...meta,
          inputTokens: raw?.inputTokens ?? null,
          outputTokens: raw?.outputTokens ?? null,
          totalTokens: raw?.totalTokens ?? null,
        });
      } catch {
        send('done', {});
      }
    } catch (err) {
      this.logger.error(err instanceof Error ? err.message : String(err));
      send('error', explainAskAiError(err));
    } finally {
      res.end();
    }
  }

  private writeText(send: (event: string, data: unknown) => void, text: string) {
    send('replace', '');
    if (!text) return;
    for (const token of text.match(/\S+\s*/g) ?? [text]) send('chunk', token);
  }
}
