export type EntitlementCodeSets = {
  featureCodes: string[];
  moduleCodes: string[];
  addonCodes: string[];
};

export type EntitlementSyncDiff = {
  features: {
    existing: string[];
    newlyEnabled: string[];
    removed: string[];
  };
  modules: {
    existing: string[];
    newlyEnabled: string[];
    removed: string[];
  };
  addons: {
    existing: string[];
    newlyEnabled: string[];
    removed: string[];
  };
};

function diffCodes(desired: string[], previous: string[]) {
  const desiredSet = new Set(desired);
  const previousSet = new Set(previous);
  const existing: string[] = [];
  const newlyEnabled: string[] = [];
  const removed: string[] = [];
  for (const code of desired) {
    if (previousSet.has(code)) existing.push(code);
    else newlyEnabled.push(code);
  }
  for (const code of previous) {
    if (!desiredSet.has(code)) removed.push(code);
  }
  return { existing, newlyEnabled, removed };
}

export function buildEntitlementSyncDiff(
  desired: EntitlementCodeSets,
  previous: EntitlementCodeSets | null | undefined,
): EntitlementSyncDiff {
  const prev = previous ?? {
    featureCodes: [],
    moduleCodes: [],
    addonCodes: [],
  };
  return {
    features: diffCodes(desired.featureCodes, prev.featureCodes),
    modules: diffCodes(desired.moduleCodes, prev.moduleCodes),
    addons: diffCodes(desired.addonCodes, prev.addonCodes),
  };
}

/** Split module codes into core modules vs add-ons for display. */
export function splitModuleAndAddonCodes(
  moduleCodes: string[],
  isAddon: (code: string) => boolean,
): { moduleCodes: string[]; addonCodes: string[] } {
  const modules: string[] = [];
  const addons: string[] = [];
  for (const code of moduleCodes) {
    if (isAddon(code)) addons.push(code);
    else modules.push(code);
  }
  return { moduleCodes: modules, addonCodes: addons };
}
