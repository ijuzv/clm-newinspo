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
  DeleteFormTemplateResponseDto,
  GetFormTemplateResponseDto,
  ListFormTemplatesRequestDto,
  ListFormTemplatesResponseDto,
  SaveFormTemplateRequestDto,
  SaveFormTemplateResponseDto,
} from './dto/index.js';
import { FormTemplatesService } from './form-templates.service.js';

/**
 * Form template REST endpoints (list, get, create, update, delete).
 *
 * Global API prefix is `api`, so routes are under `/api/form-templates`.
 * Authentication is required (Better Auth global guard).
 */
@Controller('form-templates')
export class FormTemplatesController {
  constructor(private readonly formTemplatesService: FormTemplatesService) {}

  /**
   * Lists form templates filtered by status (`published`, `draft`, `submitted`, `inactive`, or `working`).
   *
   * @route GET `/api/form-templates`
   * @param query.status - Optional status filter; defaults to all active templates when omitted.
   * @param query.page - 1-based page (default 1).
   * @param query.limit - Page size (default 9, max 100).
   * @returns {@link ListFormTemplatesResponseDto} paginated templates ordered by most recently updated.
   * @throws UnauthorizedException when the session is missing or invalid.
   */
  @Get()
  list(
    @Query() query: ListFormTemplatesRequestDto,
  ): Promise<ListFormTemplatesResponseDto> {
    return this.formTemplatesService.list(query);
  }

  /**
   * Loads a single form template with full schema for submit/preview.
   *
   * @route GET `/api/form-templates/:id`
   * @param id - Form template UUID from the path.
   * @returns {@link GetFormTemplateResponseDto} form detail including fields, options, and settings.
   * @throws BadRequestException when `id` is not a valid UUID.
   */
  @Get(':id')
  getById(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GetFormTemplateResponseDto> {
    return this.formTemplatesService.getById(id);
  }

  /**
   * Reactivates an inactive form template as a draft (same id). Sibling
   * deactivation still happens only on publish.
   *
   * @route POST `/api/form-templates/:id/reactivate`
   * @param id - Form template UUID from the path.
   * @param session - Authenticated Better Auth session used to resolve `updatedBy`.
   * @returns {@link SaveFormTemplateResponseDto} reactivated draft summary.
   */
  @Post(':id/reactivate')
  reactivate(
    @Param('id', ParseUUIDPipe) id: string,
    @Session() session: UserSession,
  ): Promise<SaveFormTemplateResponseDto> {
    return this.formTemplatesService.reactivate(id, session);
  }

  /**
   * Copies an inactive form into a new draft (new id). Title gets ` (Copy)`.
   *
   * @route POST `/api/form-templates/:id/copy`
   */
  @Post(':id/copy')
  copy(
    @Param('id', ParseUUIDPipe) id: string,
    @Session() session: UserSession,
  ): Promise<SaveFormTemplateResponseDto> {
    return this.formTemplatesService.copy(id, session);
  }

  /**
   * Creates a new form template as draft or published.
   *
   * @route POST `/api/form-templates`
   * @param dto - Parsed/typed create payload (title, schema, form_type, status).
   * @param session - Authenticated Better Auth session used to resolve `createdBy`.
   * @returns {@link SaveFormTemplateResponseDto} created template id, code, status, and message.
   */
  @Post()
  create(
    @Body() dto: SaveFormTemplateRequestDto,
    @Session() session: UserSession,
  ): Promise<SaveFormTemplateResponseDto> {
    return this.formTemplatesService.save(dto, session);
  }

  /**
   * Updates an existing form template and replaces its field graph.
   *
   * @route PUT `/api/form-templates/:id`
   * @param id - Form template UUID from the path.
   * @param dto - Parsed/typed update payload (title, schema, form_type, status).
   * @param session - Authenticated Better Auth session used to resolve `updatedBy`.
   * @returns {@link SaveFormTemplateResponseDto} updated template id, code, status, and message.
   */
  @Put(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveFormTemplateRequestDto,
    @Session() session: UserSession,
  ): Promise<SaveFormTemplateResponseDto> {
    return this.formTemplatesService.save({ ...dto, id }, session, id);
  }

  /**
   * Soft-deletes a form template (`isActive = false`).
   *
   * @route DELETE `/api/form-templates/:id`
   * @param id - Form template UUID from the path.
   * @param session - Authenticated Better Auth session used to resolve `updatedBy`.
   * @returns {@link DeleteFormTemplateResponseDto} confirmation with deleted template id.
   */
  @Delete(':id')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Session() session: UserSession,
  ): Promise<DeleteFormTemplateResponseDto> {
    return this.formTemplatesService.delete(id, session);
  }
}
