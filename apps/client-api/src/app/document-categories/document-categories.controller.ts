import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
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
  DocumentCategoriesService,
  type UpsertDocumentCategoryDto,
} from './document-categories.service.js';

@Controller('document-categories')
@UseGuards(PermissionsGuard)
export class DocumentCategoriesController {
  constructor(private readonly categories: DocumentCategoriesService) {}

  @Get()
  list(@Query('all') all?: string) {
    return this.categories.list(all !== 'true' && all !== '1');
  }

  @Get(':id')
  getById(@Param('id') id: string) {
    return this.categories.getById(id);
  }

  @Post()
  @RequirePermission(PERMISSIONS.EDIT_CONFIGURATIONS_PAGE)
  create(
    @Session() session: UserSession,
    @Body() body: UpsertDocumentCategoryDto,
  ) {
    return this.categories.create(session, body ?? {});
  }

  @Put(':id')
  @RequirePermission(PERMISSIONS.EDIT_CONFIGURATIONS_PAGE)
  update(
    @Param('id') id: string,
    @Session() session: UserSession,
    @Body() body: UpsertDocumentCategoryDto,
  ) {
    return this.categories.update(id, session, body ?? {});
  }

  @Delete(':id')
  @RequirePermission(PERMISSIONS.EDIT_CONFIGURATIONS_PAGE)
  deactivate(@Param('id') id: string, @Session() session: UserSession) {
    return this.categories.deactivate(id, session);
  }
}
