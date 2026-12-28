import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PermissionsGuard } from '../../common/permissions.guard.js';
import { PERMISSIONS } from '../../common/permissions.constants.js';
import { RequirePermission } from '../../common/require-permission.decorator.js';
import { AskAiFeedbackService } from './feedback.service.js';

@Controller('ai/feedback')
@UseGuards(PermissionsGuard)
export class AskAiFeedbackController {
  constructor(private readonly feedback: AskAiFeedbackService) {}

  @Get('questions')
  @RequirePermission(PERMISSIONS.VIEW_ASK_AI_PAGE)
  questions() {
    return this.feedback.listQuestions();
  }

  @Post('submit')
  @RequirePermission(PERMISSIONS.VIEW_ASK_AI_PAGE)
  submit(
    @Session() session: UserSession,
    @Body()
    body: {
      ratings?: { questionId: string; rating: number }[];
      feedbackComment?: string | null;
    },
  ) {
    return this.feedback.submit(session, {
      ratings: body.ratings ?? [],
      feedbackComment: body.feedbackComment,
    });
  }

  @Post('remind')
  @RequirePermission(PERMISSIONS.VIEW_ASK_AI_PAGE)
  remind(@Session() session: UserSession) {
    return this.feedback.remind(session);
  }
}
