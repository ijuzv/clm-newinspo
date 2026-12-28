import { Controller, Get, UseGuards } from '@nestjs/common';
import { PermissionsGuard } from '../common/permissions.guard.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { AdminCatalogService } from './admin.service.js';

@Controller('admin')
@UseGuards(PermissionsGuard)
export class AdminController {
  constructor(private readonly catalog: AdminCatalogService) {}

  /**
   * Product feature → module catalog (includes isAddon modules).
   */
  @Get('feature-catalog')
  @RequirePermission(
    [
      PERMISSIONS.VIEW_TENANTS,
      PERMISSIONS.EDIT_TENANT,
      PERMISSIONS.VIEW_REGISTRATIONS,
      PERMISSIONS.APPROVE_REGISTRATION,
    ],
    'any',
  )
  listFeatureCatalog() {
    return this.catalog.listFeatureCatalog();
  }

  /**
   * Flat feature list (legacy).
   */
  @Get('features')
  @RequirePermission(
    [PERMISSIONS.VIEW_TENANTS, PERMISSIONS.EDIT_TENANT],
    'any',
  )
  listFeatures() {
    return this.catalog.listFeatures();
  }

  /**
   * Active regions for tenant create/edit dropdowns.
   */
  @Get('regions')
  @RequirePermission(
    [
      PERMISSIONS.VIEW_TENANTS,
      PERMISSIONS.EDIT_TENANT,
      PERMISSIONS.VIEW_ONBOARDING,
      PERMISSIONS.EDIT_ONBOARDING,
    ],
    'any',
  )
  listRegions() {
    return this.catalog.listRegions();
  }
}
