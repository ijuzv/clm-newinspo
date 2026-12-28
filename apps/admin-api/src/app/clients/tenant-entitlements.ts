import { ApiError } from '../common/api-error.js';

export const SETTINGS_FEATURE_CODE = 'settings';
export const VENDOR_FEATURE_CODE = 'vendor';
export const CUSTOMIZATION_FEATURE_CODE = 'customization';
/** Always forced on (primary modules locked; optional modules free). */
export const FORCED_FEATURE_CODES = [
  SETTINGS_FEATURE_CODE,
  VENDOR_FEATURE_CODE,
  CUSTOMIZATION_FEATURE_CODE,
] as const;
/** When parent feature is on, these modules stay on and cannot be toggled off. */
export const LOCKED_ON_MODULE_CODES = [
  'vendor_management',
  'workflow_builder',
  'notification_builder',
] as const;
/** Optional modules under a forced feature (not auto-forced). */
export const OPTIONAL_MODULE_CODES = [
  'vendor_feedbacks',
  'form_builder',
] as const;
/** Module pairs that always move together (on/off). */
export const MODULE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['rfp_management', 'proposals_management'],
  ['contract_lifecycle', 'contract_repository'],
];

export type EntitlementWrite = {
  featureIds: string[];
  moduleIds: string[];
};

export function slugifyTenantName(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return base || 'tenant';
}

/** Ensure Settings feature + its non-addon modules are always included. */
export function withForcedSettings(
  input: EntitlementWrite,
  settingsFeatureId: string,
  settingsModuleIds: string[],
): EntitlementWrite {
  const featureIds = [...new Set([...input.featureIds, settingsFeatureId])];
  const moduleIds = [...new Set([...input.moduleIds, ...settingsModuleIds])];
  return { featureIds, moduleIds };
}

/** Force a feature + its required module ids (optional modules stay as provided). */
export function withForcedFeature(
  input: EntitlementWrite,
  featureId: string,
  requiredModuleIds: string[],
): EntitlementWrite {
  return {
    featureIds: [...new Set([...input.featureIds, featureId])],
    moduleIds: [...new Set([...input.moduleIds, ...requiredModuleIds])],
  };
}

export function assertEntitlementsPresent(input: EntitlementWrite) {
  if (!input.featureIds.length) {
    throw new ApiError(
      'VALIDATION_ERROR',
      'At least one feature must be selected before approve.',
    );
  }
  if (!input.moduleIds.length) {
    throw new ApiError(
      'VALIDATION_ERROR',
      'At least one module must be selected before approve.',
    );
  }
}

/** Forced features alone are not enough to approve. */
export function assertHasNonSettingsFeature(
  features: Array<{ featureCode: string }>,
) {
  const forced = new Set<string>(FORCED_FEATURE_CODES);
  const hasProduct = features.some((f) => !forced.has(f.featureCode));
  if (!hasProduct) {
    throw new ApiError(
      'VALIDATION_ERROR',
      'Select at least one feature other than Settings, Vendor, and Customization.',
    );
  }
}

/**
 * Enforce product rules: module pairs, locked required modules,
 * AI Summary requires contract lifecycle.
 */
export function assertEntitlementRules(input: {
  features: Array<{ id: string; featureCode: string }>;
  modules: Array<{
    id: string;
    code: string;
    featureId: string;
    isAddon: boolean;
    parentModuleId: string | null;
  }>;
}) {
  const featureById = new Map(input.features.map((f) => [f.id, f]));
  const moduleById = new Map(input.modules.map((m) => [m.id, m]));
  const moduleCodes = new Set(input.modules.map((m) => m.code));

  for (const [a, b] of MODULE_PAIRS) {
    const hasA = moduleCodes.has(a);
    const hasB = moduleCodes.has(b);
    if (hasA !== hasB) {
      throw new ApiError(
        'VALIDATION_ERROR',
        `${a} and ${b} must be enabled or disabled together.`,
      );
    }
  }

  const vendorFeature = input.features.find((f) => f.featureCode === 'vendor');
  if (vendorFeature) {
    const hasVendorMgmt = [...moduleById.values()].some(
      (m) => m.code === 'vendor_management' && m.featureId === vendorFeature.id,
    );
    if (!hasVendorMgmt) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Vendor Management is required when Vendor is enabled.',
      );
    }
  }

  const customization = input.features.find(
    (f) => f.featureCode === 'customization',
  );
  if (customization) {
    for (const code of ['workflow_builder', 'notification_builder'] as const) {
      const has = [...moduleById.values()].some(
        (m) => m.code === code && m.featureId === customization.id,
      );
      if (!has) {
        throw new ApiError(
          'VALIDATION_ERROR',
          `${code} is required when Customization is enabled.`,
        );
      }
    }
  }

  if (
    moduleCodes.has('add_on_ai_summary') &&
    !moduleCodes.has('contract_lifecycle')
  ) {
    throw new ApiError(
      'VALIDATION_ERROR',
      'AI Summary requires Contract Lifecycle to be enabled.',
    );
  }

  for (const m of input.modules) {
    if (!featureById.has(m.featureId)) {
      throw new ApiError(
        'VALIDATION_ERROR',
        `Module ${m.code} requires its parent feature to be selected.`,
      );
    }
  }
}
