import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import {
  DeleteWorkflowSetupResponseDto,
  GetWorkflowSetupResponseDto,
  ListWorkflowSetupsRequestDto,
  ListWorkflowSetupsResponseDto,
  SaveWorkflowSetupRequestDto,
  SaveWorkflowSetupResponseDto,
} from './dto/index.js';
import { WorkflowSetupsService } from './workflow-setups.service.js';

/**
 * Workflow setup REST endpoints (list, get, create, update, version, soft-delete).
 *
 * Global API prefix is `api`, so routes are under `/api/workflow-setups`.
 * Authentication is required (Better Auth global guard).
 */
@Controller('workflow-setups')
export class WorkflowSetupsController {
  constructor(private readonly workflowSetupsService: WorkflowSetupsService) {}

  /**
   * Lists workflow setups filtered by status (`published`, `draft`, or `inactive`).
   *
   * @route GET `/api/workflow-setups`
   * @param query.page - 1-based page (default 1).
   * @param query.limit - Page size (default 9, max 100).
   */
  @Get()
  list(
    @Query() query: ListWorkflowSetupsRequestDto,
  ): Promise<ListWorkflowSetupsResponseDto> {
    return this.workflowSetupsService.list(query);
  }

  /**
   * Creates a workflow setup as draft or published.
   *
   * @route POST `/api/workflow-setups`
   */
  @Post()
  create(
    @Body() dto: SaveWorkflowSetupRequestDto,
    @Session() session: UserSession,
  ): Promise<SaveWorkflowSetupResponseDto> {
    return this.workflowSetupsService.save(dto, session);
  }

  /**
   * Publishes a new version from an active published setup:
   * retires the source row (`isActive = false`) and inserts a new published row.
   *
   * Declared before `@Get(':id')` so the static `/versions` segment is registered
   * ahead of the param-only route.
   *
   * @route POST `/api/workflow-setups/:id/versions`
   */
  @Post(':id/versions')
  publishNewVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveWorkflowSetupRequestDto,
    @Session() session: UserSession,
  ): Promise<SaveWorkflowSetupResponseDto> {
    return this.workflowSetupsService.publishNewVersion(id, dto, session);
  }

  /**
   * Loads a workflow setup with levels, conditions, and options.
   *
   * @route GET `/api/workflow-setups/:id`
   */
  @Get(':id')
  getById(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GetWorkflowSetupResponseDto> {
    return this.workflowSetupsService.getById(id);
  }

  /**
   * Updates an existing draft workflow setup (in place). Published setups must use
   * `POST /workflow-setups/:id/versions`.
   *
   * @route PUT `/api/workflow-setups/:id`
   */
  @Put(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveWorkflowSetupRequestDto,
    @Session() session: UserSession,
  ): Promise<SaveWorkflowSetupResponseDto> {
    return this.workflowSetupsService.save({ ...dto, id }, session, id);
  }

  /**
   * Soft-deletes a workflow setup (`isActive = false`).
   *
   * @route DELETE `/api/workflow-setups/:id`
   */
  @Delete(':id')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Session() session: UserSession,
  ): Promise<DeleteWorkflowSetupResponseDto> {
    return this.workflowSetupsService.delete(id, session);
  }
}
