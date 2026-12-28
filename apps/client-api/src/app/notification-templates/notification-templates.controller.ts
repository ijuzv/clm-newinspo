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
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PermissionsGuard } from '../common/permissions.guard.js';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import {
  CreateNotificationTemplateRequestDto,
  GetNotificationTemplateListResponseDto,
  NotificationTemplateDetailsResponseDto,
  NotificationTemplateListFilterDto,
  NotificationTemplateTypeDropdownResponseDto,
  UpdateNotificationTemplateRequestDto,
  UpdateNotificationTemplateResponseDto,
} from './dto/index.js';
import { NotificationTemplatesService } from './notification-templates.service.js';

/**
 * Notification template REST endpoints (create, update, soft-delete, list, details).
 *
 * Global API prefix is `api`, so routes are under `/api/notification-template`.
 * Authentication is required (Better Auth global guard).
 */
@Controller('notification-template')
@UseGuards(PermissionsGuard)
export class NotificationTemplatesController {
  constructor(
    private readonly notificationTemplatesService: NotificationTemplatesService,
  ) {}

  /**
   * Creates a notification template.
   *
   * @route POST `/api/notification-template`
   */
  @Post()
  @RequirePermission(PERMISSIONS.ADD_NOTIFICATION_BUILDER_PAGE)
  create(
    @Body() dto: CreateNotificationTemplateRequestDto,
    @Session() session: UserSession,
  ): Promise<UpdateNotificationTemplateResponseDto> {
    return this.notificationTemplatesService.create(dto, session);
  }

  /**
   * Paginated list of notification templates.
   *
   * @route GET `/api/notification-template/list`
   */
  @Get('list')
  @RequirePermission(PERMISSIONS.VIEW_NOTIFICATION_BUILDER_PAGE)
  list(
    @Query() filter: NotificationTemplateListFilterDto,
    @Session() session: UserSession,
  ): Promise<GetNotificationTemplateListResponseDto> {
    return this.notificationTemplatesService.list(filter, session);
  }

  /**
   * Loads notification template details by id.
   *
   * @route GET `/api/notification-template/details/:notificationTemplateId`
   */
  @Get('details/:notificationTemplateId')
  @RequirePermission(PERMISSIONS.DETAILED_NOTIFICATION_BUILDER_PAGE)
  getById(
    @Param('notificationTemplateId', ParseUUIDPipe)
    notificationTemplateId: string,
    @Session() session: UserSession,
  ): Promise<NotificationTemplateDetailsResponseDto> {
    return this.notificationTemplatesService.getById(
      notificationTemplateId,
      session,
    );
  }

  /**
   * Updates a notification template by id.
   *
   * @route PUT `/api/notification-template/:notificationTemplateId`
   */
  @Put(':notificationTemplateId')
  @RequirePermission(PERMISSIONS.DETAILED_NOTIFICATION_BUILDER_PAGE)
  update(
    @Param('notificationTemplateId', ParseUUIDPipe)
    notificationTemplateId: string,
    @Body() dto: UpdateNotificationTemplateRequestDto,
    @Session() session: UserSession,
  ): Promise<UpdateNotificationTemplateResponseDto> {
    return this.notificationTemplatesService.update(
      notificationTemplateId,
      dto,
      session,
    );
  }

  /**
   * Soft-deletes a notification template (`active = false`).
   *
   * @route DELETE `/api/notification-template/:notificationTemplateId`
   */
  @Delete(':notificationTemplateId')
  @RequirePermission(PERMISSIONS.DETAILED_NOTIFICATION_BUILDER_PAGE)
  remove(
    @Param('notificationTemplateId', ParseUUIDPipe)
    notificationTemplateId: string,
    @Session() session: UserSession,
  ): Promise<UpdateNotificationTemplateResponseDto> {
    return this.notificationTemplatesService.delete(
      notificationTemplateId,
      session,
    );
  }
}

/**
 * Notification template type dropdown endpoint.
 *
 * Global API prefix is `api`, so route is `/api/notification-template-type/dropdown`.
 */
@Controller('notification-template-type')
@UseGuards(PermissionsGuard)
export class NotificationTemplateTypesController {
  constructor(
    private readonly notificationTemplatesService: NotificationTemplatesService,
  ) {}

  /**
   * Lists active notification template types for dropdowns (`id`, `name`, `code`).
   *
   * @route GET `/api/notification-template-type/dropdown`
   * @query excludeUsed - When true, hide types that already have an active template.
   * @query keepTypeId - Keep this type id even when excludeUsed (edit form).
   */
  @Get('dropdown')
  @RequirePermission(PERMISSIONS.VIEW_NOTIFICATION_BUILDER_PAGE)
  getDropdown(
    @Session() session: UserSession,
    @Query('excludeUsed') excludeUsed?: string,
    @Query('keepTypeId') keepTypeId?: string,
  ): Promise<NotificationTemplateTypeDropdownResponseDto> {
    return this.notificationTemplatesService.getTypeDropdown(session, {
      excludeUsed,
      keepTypeId,
    });
  }
}
