/**
 * Vendor Ask AI uses VendorsService, the same methods as GET /vendors.
 * That controller checks VIEW_VENDOR_PAGE. The service does not, so this check stays here.
 */

import { Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ActorPermissionsService } from '../../../common/actor-permissions.service.js';
import { PERMISSIONS } from '../../../common/permissions.constants.js';
import { resolveActorProfileId } from '../../../user-management/common/actor.js';
import {
  VendorsService,
  type VendorCompletenessQuery,
  type VendorListQuery,
  type VendorStatisticsQuery,
} from '../../../vendors/vendors.service.js';
import { VENDOR_ASK_AI_ACCESS_DENIED } from '../../ask-ai-module-access.js';

export { VENDOR_ASK_AI_ACCESS_DENIED };

@Injectable()
export class VendorsAskAiService {
  constructor(
    private readonly vendors: VendorsService,
    private readonly actorPermissions: ActorPermissionsService,
    private readonly db: PrismaService,
  ) {}

  /** Null when the user may read vendors. Otherwise the denial sentence. */
  async accessDenial(session: UserSession): Promise<string | null> {
    const profileId = await resolveActorProfileId(this.db, session);
    const { permissions } = await this.actorPermissions.resolveForProfile(profileId);
    if (permissions.includes(PERMISSIONS.VIEW_VENDOR_PAGE)) return null;
    return VENDOR_ASK_AI_ACCESS_DENIED;
  }

  list(query: VendorListQuery) {
    return this.vendors.findAll({ ...query, searchMode: 'ai' });
  }

  detail(id: string) {
    return this.vendors.findOne(id);
  }

  statistics(query: VendorStatisticsQuery) {
    return this.vendors.getStatistics(query);
  }

  completeness(query: VendorCompletenessQuery) {
    return this.vendors.getCompleteness(query);
  }

  countryId(name: string) {
    return this.vendors.findCountryIdByName(name);
  }
}
