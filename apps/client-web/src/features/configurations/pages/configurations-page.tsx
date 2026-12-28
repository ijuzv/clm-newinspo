import { useMemo, useState } from 'react';
import { Cog6ToothIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { PageHeader } from '../../../components/layout/page.js';
import { SegmentTabs } from '../../../components/segment-tabs.js';
import { useConfigModuleAccess } from '../use-config-module-access.js';
import { ModulePrefixPanel } from '../components/module-prefix-panel.js';
import { PlatformSettingsPanel } from '../components/platform-settings-panel.js';
import { TriggersPanel } from '../components/triggers-panel.js';
import { RfpCategoriesPanel } from '../components/rfp-categories-panel.js';
import {
  useModulePrefixesQuery,
  usePlatformSettingsQuery,
  useTriggersQuery,
} from '../api/queries.js';

type ConfigTab = 'platform' | 'prefix' | 'triggers' | 'category';

const TABS: readonly ConfigTab[] = [
  'platform',
  'prefix',
  'triggers',
  'category',
] as const;

export function ConfigurationsPage() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<ConfigTab>('platform');
  const { showPrefixTab, showTriggersTab } = useConfigModuleAccess();

  const platformQuery = usePlatformSettingsQuery();
  const prefixesQuery = useModulePrefixesQuery();
  const triggersQuery = useTriggersQuery();

  const visibleTabs = useMemo(
    () =>
      TABS.filter((id) => {
        if (id === 'prefix') return showPrefixTab;
        if (id === 'triggers') return showTriggersTab;
        return true;
      }),
    [showPrefixTab, showTriggersTab],
  );

  const resolvedTab = visibleTabs.includes(activeTab)
    ? activeTab
    : (visibleTabs[0] ?? 'platform');

  const tabItems = useMemo(
    () =>
      visibleTabs.map((id) => ({
        id,
        label: t(`configurations:tabs.${id}`),
      })),
    [t, visibleTabs],
  );

  const loading =
    platformQuery.isLoading ||
    prefixesQuery.isLoading ||
    triggersQuery.isLoading;
  const error =
    platformQuery.error || prefixesQuery.error || triggersQuery.error;

  if (loading) {
    return (
      <div className="clm-config-page">
        <p className="text-sm text-brand-ink/60">{t('common:loading')}</p>
      </div>
    );
  }

  if (error || !platformQuery.data) {
    return (
      <div className="clm-config-page">
        <p className="text-sm text-danger">
          {error instanceof Error
            ? error.message
            : t('configurations:loadFailed')}
        </p>
      </div>
    );
  }

  return (
    <div
      className={
        resolvedTab === 'category'
          ? 'clm-config-page clm-config-page--fill'
          : 'clm-config-page'
      }
    >
      <PageHeader
        title={t('configurations:title')}
        description={t('configurations:description')}
        icon={Cog6ToothIcon}
        className="!mb-3 shrink-0"
      />
      <div className="clm-config-page__content">
        <SegmentTabs
          aria-label={t('configurations:tabsAria')}
          items={tabItems}
          value={resolvedTab}
          onChange={setActiveTab}
        />

        {resolvedTab === 'platform' ? (
          <PlatformSettingsPanel value={platformQuery.data} />
        ) : null}

        {resolvedTab === 'prefix' ? (
          <ModulePrefixPanel values={prefixesQuery.data ?? []} />
        ) : null}

        {resolvedTab === 'triggers' ? (
          <TriggersPanel triggers={triggersQuery.data ?? []} />
        ) : null}

        {resolvedTab === 'category' ? <RfpCategoriesPanel /> : null}
      </div>
    </div>
  );
}
