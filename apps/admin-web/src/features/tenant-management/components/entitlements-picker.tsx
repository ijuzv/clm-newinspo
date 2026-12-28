import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from '@clm/language';
import type { CatalogFeature, CatalogModule } from '../api/tenants-api.js';

type Props = {
  catalog: CatalogFeature[];
  selectedFeatureIds: Set<string>;
  selectedModuleIds: Set<string>;
  lockedFeatureCodes?: string[];
  disabled?: boolean;
  onChange: (next: {
    featureIds: string[];
    moduleIds: string[];
  }) => void;
};

const DEFAULT_LOCKED_ON = ['settings', 'vendor', 'customization'];
/** Locked on with parent feature; cannot be toggled off. */
const LOCKED_ON_MODULES = new Set([
  'vendor_management',
  'workflow_builder',
  'notification_builder',
]);
/** Under a locked feature, these modules stay freely toggleable. */
const TOGGLEABLE_WHEN_FEATURE_LOCKED = new Set([
  'vendor_feedbacks',
  'form_builder',
]);
const MODULE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['rfp_management', 'proposals_management'],
  ['contract_lifecycle', 'contract_repository'],
];

/**
 * When a feature is turned on, only these non-addon modules come on by default.
 * Missing feature code → all non-addon modules.
 * Empty array → feature on with no modules until toggled.
 */
const FEATURE_DEFAULT_MODULES: Record<string, string[]> = {
  procurement: ['rfp_management', 'proposals_management'],
  contract_management: ['contract_lifecycle', 'contract_repository'],
  vendor: ['vendor_management'],
  finance: [],
  // form toggleable, starts off; workflow + notification forced on via LOCKED_ON_MODULES
  customization: [],
};

function pairCodesFor(code: string): string[] {
  for (const [a, b] of MODULE_PAIRS) {
    if (code === a || code === b) return [a, b];
  }
  return [code];
}

function Toggle({
  checked,
  disabled,
  onChange,
  'aria-label': ariaLabel,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  'aria-label': string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      className={`feature-toggle${checked ? ' is-on' : ''}${disabled ? ' is-disabled' : ''}`}
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
    >
      <span className="feature-toggle-thumb" aria-hidden />
    </button>
  );
}

export function EntitlementsPicker({
  catalog,
  selectedFeatureIds,
  selectedModuleIds,
  lockedFeatureCodes = DEFAULT_LOCKED_ON,
  disabled,
  onChange,
}: Props) {
  const { t } = useTranslation();
  const lockedOn = useMemo(
    () => new Set(lockedFeatureCodes),
    [lockedFeatureCodes],
  );
  const [selectedId, setSelectedId] = useState('');

  const selectableCatalog = catalog;

  useEffect(() => {
    if (!selectableCatalog.length) return;
    if (!selectableCatalog.some((f) => f.id === selectedId)) {
      setSelectedId(selectableCatalog[0]!.id);
    }
  }, [selectableCatalog, selectedId]);

  const activeId =
    selectableCatalog.some((f) => f.id === selectedId)
      ? selectedId
      : (selectableCatalog[0]?.id ?? '');
  const selected = selectableCatalog.find((f) => f.id === activeId);

  const moduleByCode = useMemo(() => {
    const map = new Map<string, CatalogModule>();
    for (const f of catalog) {
      for (const m of f.modules) map.set(m.code, m);
    }
    return map;
  }, [catalog]);

  function defaultModuleIds(feature: CatalogFeature): string[] {
    const codes = FEATURE_DEFAULT_MODULES[feature.code];
    const nonAddon = feature.modules.filter((m) => !m.isAddon);
    if (codes === undefined) return nonAddon.map((m) => m.id);
    if (codes.length === 0) return [];
    const want = new Set(codes);
    return nonAddon.filter((m) => want.has(m.code)).map((m) => m.id);
  }

  function applyPairs(moduleIds: Set<string>) {
    for (const [a, b] of MODULE_PAIRS) {
      const ma = moduleByCode.get(a);
      const mb = moduleByCode.get(b);
      if (!ma || !mb) continue;
      const on = moduleIds.has(ma.id) || moduleIds.has(mb.id);
      if (on) {
        moduleIds.add(ma.id);
        moduleIds.add(mb.id);
      } else {
        moduleIds.delete(ma.id);
        moduleIds.delete(mb.id);
      }
    }
  }

  function emit(featureIds: Set<string>, moduleIds: Set<string>) {
    for (const f of catalog) {
      if (lockedOn.has(f.code)) {
        featureIds.add(f.id);
        for (const m of f.modules) {
          if (LOCKED_ON_MODULES.has(m.code)) {
            moduleIds.add(m.id);
            continue;
          }
          // Settings-style lock: force all non-addon modules.
          // Vendor/Customization keep optional modules free.
          if (
            !m.isAddon &&
            !TOGGLEABLE_WHEN_FEATURE_LOCKED.has(m.code)
          ) {
            moduleIds.add(m.id);
          }
        }
      }
    }

    applyPairs(moduleIds);

    // Drop AI Summary when contract lifecycle is off
    const lifecycle = moduleByCode.get('contract_lifecycle');
    const aiSummary = moduleByCode.get('add_on_ai_summary');
    if (lifecycle && aiSummary && !moduleIds.has(lifecycle.id)) {
      moduleIds.delete(aiSummary.id);
    }

    for (const f of catalog) {
      if (featureIds.has(f.id)) continue;
      for (const m of f.modules) moduleIds.delete(m.id);
    }
    for (const f of catalog) {
      for (const m of f.modules) {
        if (
          m.isAddon &&
          m.parentModuleId &&
          !moduleIds.has(m.parentModuleId)
        ) {
          moduleIds.delete(m.id);
        }
      }
    }
    onChange({
      featureIds: [...featureIds],
      moduleIds: [...moduleIds],
    });
  }

  function toggleFeature(feature: CatalogFeature, on: boolean) {
    if (lockedOn.has(feature.code) || disabled) {
      return;
    }
    const featureIds = new Set(selectedFeatureIds);
    const moduleIds = new Set(selectedModuleIds);
    if (on) {
      featureIds.add(feature.id);
      for (const id of defaultModuleIds(feature)) moduleIds.add(id);
    } else {
      featureIds.delete(feature.id);
      for (const m of feature.modules) moduleIds.delete(m.id);
    }
    emit(featureIds, moduleIds);
  }

  function toggleModule(
    feature: CatalogFeature,
    mod: CatalogModule,
    on: boolean,
  ) {
    if (disabled) return;
    if (LOCKED_ON_MODULES.has(mod.code)) return;
    if (
      lockedOn.has(feature.code) &&
      !TOGGLEABLE_WHEN_FEATURE_LOCKED.has(mod.code)
    ) {
      return;
    }

    const featureIds = new Set(selectedFeatureIds);
    const moduleIds = new Set(selectedModuleIds);

    if (mod.isAddon) {
      if (on) {
        if (mod.parentModuleId && !moduleIds.has(mod.parentModuleId)) return;
        featureIds.add(feature.id);
        moduleIds.add(mod.id);
      } else {
        moduleIds.delete(mod.id);
      }
      emit(featureIds, moduleIds);
      return;
    }

    const codes = pairCodesFor(mod.code);
    if (on) {
      featureIds.add(feature.id);
      for (const code of codes) {
        const m = moduleByCode.get(code);
        if (m) moduleIds.add(m.id);
      }
    } else {
      for (const code of codes) {
        const m = moduleByCode.get(code);
        if (m) moduleIds.delete(m.id);
      }
      // Locked features (e.g. Vendor) stay on even if optional modules are off.
      if (!lockedOn.has(feature.code)) {
        const anyCore = feature.modules.some(
          (m) => !m.isAddon && moduleIds.has(m.id),
        );
        if (!anyCore) {
          featureIds.delete(feature.id);
          for (const m of feature.modules) moduleIds.delete(m.id);
        }
      }
    }
    emit(featureIds, moduleIds);
  }

  function modulesOnCount(feature: CatalogFeature) {
    if (!selectedFeatureIds.has(feature.id)) return 0;
    return feature.modules.filter((m) => selectedModuleIds.has(m.id)).length;
  }

  if (!selectableCatalog.length) {
    return (
      <p className="text-sm text-[var(--admin-muted)]">
        {t('tenantManagement:features.emptyCatalog', {
          defaultValue: 'No features available in the catalog.',
        })}
      </p>
    );
  }

  return (
    <div className="feature-split">
      <aside
        className="feature-list-pane"
        aria-label={t('tenantManagement:features.title')}
      >
        <p className="feature-section-label feature-list-label">
          {t('tenantManagement:features.title')}
        </p>
        <ul className="feature-list">
          {selectableCatalog.map((feature) => {
            const active = feature.id === activeId;
            const on = selectedFeatureIds.has(feature.id);
            const modulesOn = modulesOnCount(feature);
            return (
              <li key={feature.id}>
                <button
                  type="button"
                  className={`feature-list-item${active ? ' is-active' : ''}`}
                  aria-current={active ? 'true' : undefined}
                  onClick={() => setSelectedId(feature.id)}
                >
                  <span className="feature-list-item-main">
                    <span className="feature-list-item-name">{feature.name}</span>
                    <span className="feature-list-item-meta">
                      {modulesOn}/{feature.modules.length}{' '}
                      {t('tenantManagement:features.clientFeatures').toLowerCase()}
                    </span>
                  </span>
                  <span
                    className={`feature-list-dot${on ? ' is-on' : ''}`}
                    aria-hidden
                  />
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <section className="feature-detail-pane">
        {selected ? (
          <FeatureDetail
            feature={selected}
            featureOn={selectedFeatureIds.has(selected.id)}
            selectedModuleIds={selectedModuleIds}
            featureLockedOn={lockedOn.has(selected.code)}
            disabled={disabled}
            onToggleFeature={(on) => toggleFeature(selected, on)}
            onToggleModule={(mod, on) => toggleModule(selected, mod, on)}
          />
        ) : (
          <div className="feature-detail-empty">
            {t('tenantManagement:features.selectPrompt')}
          </div>
        )}
      </section>
    </div>
  );
}

function FeatureDetail({
  feature,
  featureOn,
  selectedModuleIds,
  featureLockedOn,
  disabled,
  onToggleFeature,
  onToggleModule,
}: {
  feature: CatalogFeature;
  featureOn: boolean;
  selectedModuleIds: Set<string>;
  featureLockedOn: boolean;
  disabled?: boolean;
  onToggleFeature: (on: boolean) => void;
  onToggleModule: (mod: CatalogModule, on: boolean) => void;
}) {
  const { t } = useTranslation();
  const modules = feature.modules ?? [];
  const modulesOn = featureOn
    ? modules.filter((m) => selectedModuleIds.has(m.id)).length
    : 0;

  return (
    <div className="feature-detail">
      <div className="feature-detail-header">
        <div className="min-w-0 flex-1">
          <h3 className="feature-detail-title">{feature.name}</h3>
          {feature.description ? (
            <p className="feature-detail-desc">{feature.description}</p>
          ) : null}
          <p className="feature-detail-stats">
            {modulesOn}/{modules.length}{' '}
            {t('tenantManagement:features.clientFeatures').toLowerCase()}
            {featureLockedOn ? ' · always on' : null}
          </p>
        </div>
        <div className="feature-detail-toggle">
          <span className="feature-detail-toggle-label">
            {t('tenantManagement:features.featureAccess')}
          </span>
          <Toggle
            checked={featureOn}
            disabled={disabled || featureLockedOn}
            aria-label={feature.name}
            onChange={onToggleFeature}
          />
        </div>
      </div>

      <div className="feature-detail-modules">
        <p className="feature-section-label">
          {t('tenantManagement:features.clientFeatures')}
        </p>
        <p className="feature-detail-desc">
          {t('tenantManagement:features.clientFeaturesHint')}
        </p>
        {modules.length === 0 ? (
          <p className="text-sm text-[var(--admin-muted)]">No modules</p>
        ) : (
          modules.map((mod) => {
            const parentOn =
              mod.isAddon && mod.parentModuleId
                ? selectedModuleIds.has(mod.parentModuleId)
                : true;
            const moduleLocked =
              LOCKED_ON_MODULES.has(mod.code) ||
              (featureLockedOn &&
                !TOGGLEABLE_WHEN_FEATURE_LOCKED.has(mod.code));
            const moduleOn = featureOn && selectedModuleIds.has(mod.id);
            const switchDisabled = Boolean(
              disabled ||
                !featureOn ||
                moduleLocked ||
                (mod.isAddon && !parentOn),
            );
            return (
              <div key={mod.id} className="feature-module-row">
                <div className="min-w-0 flex-1">
                  <p className="feature-module-row-title">
                    {mod.name}
                    {mod.isAddon ? (
                      <span className="ml-1.5 text-xs font-normal text-[var(--admin-muted)]">
                        Add-on
                      </span>
                    ) : null}
                    {moduleLocked ? (
                      <span className="ml-1.5 text-xs font-normal text-[var(--admin-muted)]">
                        required
                      </span>
                    ) : null}
                  </p>
                  <p className="feature-module-row-meta">
                    {!parentOn && mod.isAddon
                      ? 'Enable parent module first'
                      : (mod.description ?? mod.code)}
                  </p>
                </div>
                <Toggle
                  checked={moduleOn}
                  disabled={switchDisabled}
                  aria-label={mod.name}
                  onChange={(on) => onToggleModule(mod, on)}
                />
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
