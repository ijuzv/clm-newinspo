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
import { PrismaService } from '@clm/client-database';
import { PermissionsGuard } from '../common/permissions.guard.js';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import { resolveActorProfileId } from '../user-management/common/actor.js';
import type {
  CreateVendorDto,
  UpdateVendorDto,
} from './dto/vendor-request.dto.js';
import {
  VendorsService,
  type VendorCompletenessQuery,
  type VendorListQuery,
  type VendorStatisticsQuery,
} from './vendors.service.js';

@Controller('vendors')
@UseGuards(PermissionsGuard)
export class VendorsController {
  constructor(
    private readonly vendors: VendorsService,
    private readonly db: PrismaService,
  ) {}

  @Get()
  @RequirePermission(PERMISSIONS.VIEW_VENDOR_PAGE)
  async findAll(@Query() query: VendorListQuery, @Session() session: UserSession) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.vendors.findAll(query, actorId);
  }

  /** Must be declared before `:id` or Nest treats "statistics" as an id. */
  @Get('statistics')
  @RequirePermission(PERMISSIONS.VIEW_VENDOR_PAGE)
  statistics(@Query() query: VendorStatisticsQuery) {
    return this.vendors.getStatistics(query);
  }

  /** Must be declared before `:id`. */
  @Get('completeness')
  @RequirePermission(PERMISSIONS.VIEW_VENDOR_PAGE)
  completeness(@Query() query: VendorCompletenessQuery) {
    return this.vendors.getCompleteness(query);
  }

  /** Active choices for the vendor category multi-select. */
  @Get('category-options')
  @RequirePermission(PERMISSIONS.VIEW_VENDOR_PAGE)
  categoryOptions(
    @Query() query: { page?: string; pageSize?: string; search?: string },
  ) {
    return this.vendors.categoryOptions(query);
  }

  /** Must be declared before `:id`. Wrapped so Nest never sends an empty body for null. */
  @Get('organisation-nda')
  @RequirePermission(PERMISSIONS.VIEW_VENDOR_PAGE)
  async getOrganisationNda() {
    const nda = await this.vendors.getOrganisationNda();
    return { nda };
  }

  /** Must be declared before `:id` / `:id/reactivate`. */
  @Post('organisation-nda')
  @RequirePermission(PERMISSIONS.ADD_VENDOR_PAGE)
  async uploadOrganisationNda(
    @Body()
    body: {
      fileKey: string;
      originalFileName?: string | null;
      fileType?: string | null;
      sizeInBytes?: number | null;
    },
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.vendors.uploadOrganisationNda(actorId, body);
  }

  /** Vendor signed copy — must be before `:id`. */
  @Post('vendor-nda')
  @RequirePermission(PERMISSIONS.VIEW_VENDOR_PAGE)
  async uploadVendorNda(
    @Body()
    body: {
      fileKey: string;
      originalFileName?: string | null;
      fileType?: string | null;
      sizeInBytes?: number | null;
    },
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.vendors.uploadVendorNda(actorId, body);
  }

  @Get(':id')
  @RequirePermission(
    [PERMISSIONS.VIEW_VENDOR_PAGE, PERMISSIONS.ADD_CONTRACT_PAGE],
    'any',
  )
  async findOne(@Param('id') id: string, @Session() session: UserSession) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.vendors.findOne(id, actorId);
  }

  @Get(':id/vendor-nda')
  @RequirePermission(PERMISSIONS.VIEW_VENDOR_PAGE)
  async getVendorNda(@Param('id') id: string) {
    const nda = await this.vendors.getVendorNda(id);
    return { nda };
  }

  @Post(':id/verify-nda')
  @RequirePermission(PERMISSIONS.ADD_VENDOR_PAGE)
  async verifyVendorNda(
    @Param('id') id: string,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.vendors.verifyVendorOrganisationNda(id, actorId);
  }

  @Post(':id/reject-nda')
  @RequirePermission(PERMISSIONS.ADD_VENDOR_PAGE)
  async rejectVendorNda(
    @Param('id') id: string,
    @Body() body: { rejectComments?: string | null },
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.vendors.rejectVendorOrganisationNda(
      id,
      actorId,
      body?.rejectComments ?? '',
    );
  }

  @Post()
  @RequirePermission(PERMISSIONS.ADD_VENDOR_PAGE)
  async create(@Body() body: CreateVendorDto, @Session() session: UserSession) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.vendors.create(body, actorId);
  }

  @Patch(':id')
  @RequirePermission(PERMISSIONS.ADD_VENDOR_PAGE)
  async update(
    @Param('id') id: string,
    @Body() body: UpdateVendorDto,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.vendors.update(id, body, actorId);
  }

  @Delete(':id')
  @RequirePermission(PERMISSIONS.ADD_VENDOR_PAGE)
  async remove(@Param('id') id: string, @Session() session: UserSession) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.vendors.delete(id, actorId);
  }

  @Post(':id/reactivate')
  @RequirePermission(PERMISSIONS.ADD_VENDOR_PAGE)
  async reactivate(@Param('id') id: string, @Session() session: UserSession) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.vendors.reactivate(id, actorId);
  }
}
