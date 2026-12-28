import { ApiError } from '../common/api-error.js';
import {
  assertEntitlementsPresent,
  assertEntitlementRules,
  assertHasNonSettingsFeature,
  withForcedSettings,
  withForcedFeature,
  CUSTOMIZATION_FEATURE_CODE,
  SETTINGS_FEATURE_CODE,
  VENDOR_FEATURE_CODE,
  type EntitlementWrite,
} from './tenant-entitlements.js';

type Tx = {
  catalogFeature: {
    findMany: (args: unknown) => Promise<
      Array<{ id: string; featureCode: string; isActive: boolean }>
    >;
    findFirst: (args: unknown) => Promise<{ id: string } | null>;
  };
  catalogModule: {
    findMany: (args: unknown) => Promise<
      Array<{
        id: string;
        featureId: string;
        code: string;
        isAddon: boolean;
        parentModuleId: string | null;
        isActive: boolean;
      }>
    >;
  };
  tenantFeatures: {
    deleteMany: (args: unknown) => Promise<unknown>;
    createMany: (args: unknown) => Promise<unknown>;
  };
  tenantModules: {
    deleteMany: (args: unknown) => Promise<unknown>;
    createMany: (args: unknown) => Promise<unknown>;
  };
};

export async function clearTenantEntitlements(tx: Tx, tenantId: string) {
  await tx.tenantModules.deleteMany({ where: { tenantId } });
  await tx.tenantFeatures.deleteMany({ where: { tenantId } });
}

async function requiredModuleId(
  tx: Tx,
  featureId: string,
  code: string,
  label: string,
) {
  const rows = await tx.catalogModule.findMany({
    where: { featureId, code, isActive: true },
  });
  if (!rows.length) {
    throw new ApiError('VALIDATION_ERROR', `${label} is not configured.`);
  }
  return rows[0]!.id;
}

export async function replaceTenantEntitlements(
  tx: Tx,
  tenantId: string,
  raw: EntitlementWrite,
  actorId: string,
) {
  const settingsFeature = await tx.catalogFeature.findFirst({
    where: { featureCode: SETTINGS_FEATURE_CODE, isActive: true },
  });
  if (!settingsFeature) {
    throw new ApiError('VALIDATION_ERROR', 'Settings feature is not configured.');
  }

  const settingsModules = await tx.catalogModule.findMany({
    where: {
      featureId: settingsFeature.id,
      isAddon: false,
      isActive: true,
    },
  });

  const vendorFeature = await tx.catalogFeature.findFirst({
    where: { featureCode: VENDOR_FEATURE_CODE, isActive: true },
  });
  if (!vendorFeature) {
    throw new ApiError('VALIDATION_ERROR', 'Vendor feature is not configured.');
  }
  const vendorManagementId = await requiredModuleId(
    tx,
    vendorFeature.id,
    'vendor_management',
    'Vendor Management module',
  );

  const customizationFeature = await tx.catalogFeature.findFirst({
    where: { featureCode: CUSTOMIZATION_FEATURE_CODE, isActive: true },
  });
  if (!customizationFeature) {
    throw new ApiError(
      'VALIDATION_ERROR',
      'Customization feature is not configured.',
    );
  }
  const workflowBuilderId = await requiredModuleId(
    tx,
    customizationFeature.id,
    'workflow_builder',
    'Workflow Builder module',
  );
  const notificationBuilderId = await requiredModuleId(
    tx,
    customizationFeature.id,
    'notification_builder',
    'Notifications Builder module',
  );

  let input = withForcedSettings(
    raw,
    settingsFeature.id,
    settingsModules.map((m) => m.id),
  );
  input = withForcedFeature(input, vendorFeature.id, [vendorManagementId]);
  // Customization always on; workflow + notification locked; form optional.
  input = withForcedFeature(input, customizationFeature.id, [
    workflowBuilderId,
    notificationBuilderId,
  ]);
  assertEntitlementsPresent(input);

  const features = await tx.catalogFeature.findMany({
    where: { id: { in: input.featureIds }, isActive: true },
  });
  if (features.length !== input.featureIds.length) {
    throw new ApiError('VALIDATION_ERROR', 'One or more featureIds are invalid.');
  }
  assertHasNonSettingsFeature(features);

  const modules = await tx.catalogModule.findMany({
    where: { id: { in: input.moduleIds }, isActive: true },
  });
  if (modules.length !== input.moduleIds.length) {
    throw new ApiError('VALIDATION_ERROR', 'One or more moduleIds are invalid.');
  }

  assertEntitlementRules({ features, modules });

  const featureIdSet = new Set(input.featureIds);
  const moduleIdSet = new Set(input.moduleIds);

  for (const mod of modules) {
    if (!featureIdSet.has(mod.featureId)) {
      throw new ApiError(
        'VALIDATION_ERROR',
        `Module ${mod.code} requires its parent feature to be selected.`,
      );
    }
    if (mod.isAddon) {
      if (!mod.parentModuleId || !moduleIdSet.has(mod.parentModuleId)) {
        throw new ApiError(
          'VALIDATION_ERROR',
          `Add-on ${mod.code} requires its parent module to be enabled.`,
        );
      }
    }
  }

  const finalModuleIds = [...new Set(input.moduleIds)];

  const now = new Date();
  await clearTenantEntitlements(tx, tenantId);
  await tx.tenantFeatures.createMany({
    data: input.featureIds.map((featureId) => ({
      tenantId,
      featureId,
      isEnabled: true,
      enabledAt: now,
      createdBy: actorId,
      updatedBy: actorId,
    })),
  });
  await tx.tenantModules.createMany({
    data: finalModuleIds.map((moduleId) => ({
      tenantId,
      moduleId,
      isEnabled: true,
      enabledAt: now,
      createdBy: actorId,
      updatedBy: actorId,
    })),
  });
}
