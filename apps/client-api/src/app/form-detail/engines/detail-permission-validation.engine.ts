import { ForbiddenException, Injectable } from '@nestjs/common';
import type { ContractDetailTabType } from '../constants/tab-types.js';

export type DetailPermissionContext = {
  profileId: string;
  isAdmin: boolean;
  permissionCodes: string[];
  tabType: ContractDetailTabType;
};

/**
 * Tab permission gate for form-detail (`tabType` = component code).
 */
@Injectable()
export class DetailPermissionValidationEngine {
  async assertTabPermission(ctx: DetailPermissionContext): Promise<void> {
    if (ctx.permissionCodes.includes(ctx.tabType)) return;
    throw new ForbiddenException('No permission for this contract tab');
  }
}
