import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AdminPrismaService } from '@clm/admin-database';
import { PermissionsGuard } from '../common/permissions.guard.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { resolveActorProfileId } from '../user-management/common/actor.js';
import { GuidesService } from './guides.service.js';
import type { GuideBlockInput } from './guide-blocks.js';

type SaveBody = {
  title?: string;
  description?: string | null;
  sortOrder?: number;
  articles?: {
    id?: string;
    title?: string;
    summary?: string | null;
    moduleCode?: string | null;
    sortOrder?: number;
    blocks?: GuideBlockInput[];
  }[];
};

@Controller('guides')
@UseGuards(PermissionsGuard)
@RequirePermission(PERMISSIONS.MANAGE_GUIDES)
export class GuidesController {
  constructor(
    private readonly guides: GuidesService,
    private readonly db: AdminPrismaService,
  ) {}

  @Get()
  list(
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.guides.list({
      q,
      status,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Get('related-modules')
  relatedModules() {
    return this.guides.relatedModules();
  }

  @Get('sync/tenants')
  syncTenants() {
    return this.guides.syncTenants();
  }

  @Post('sync/:tenantId')
  syncTenant(@Param('tenantId') tenantId: string) {
    return this.guides.syncTenant(tenantId);
  }

  @Post('presign-upload')
  presign(@Body() body: { filename?: string; contentType?: string }) {
    return this.guides.presignUpload(body);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.guides.get(id);
  }

  @Post()
  async create(@Body() body: SaveBody, @Session() session: UserSession) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.guides.create(
      {
        title: body.title ?? '',
        description: body.description,
        sortOrder: body.sortOrder,
        articles: (body.articles ?? []).map((article) => ({
          ...article,
          title: article.title ?? '',
        })),
      },
      actorId,
    );
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() body: SaveBody,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.guides.update(
      id,
      {
        title: body.title ?? '',
        description: body.description,
        sortOrder: body.sortOrder,
        articles: (body.articles ?? []).map((article) => ({
          ...article,
          title: article.title ?? '',
        })),
      },
      actorId,
    );
  }

  @Post(':id/publish')
  async publish(@Param('id') id: string, @Session() session: UserSession) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.guides.publish(id, actorId);
  }

  @Post(':id/unpublish')
  async unpublish(@Param('id') id: string, @Session() session: UserSession) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.guides.unpublish(id, actorId);
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Session() session: UserSession) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.guides.remove(id, actorId);
  }
}
