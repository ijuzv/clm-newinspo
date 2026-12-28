import { useEffect, useMemo, useState } from 'react';
import {
  BuildingOffice2Icon,
  CubeIcon,
  KeyIcon,
  PuzzlePieceIcon,
  ShieldCheckIcon,
  UsersIcon,
} from '@heroicons/react/24/outline';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { PageHeader } from '../../../components/layout/page.js';
import { FeatureScrollPage } from '../../rfp-management/components/procurement-ui.js';
import {
  UM_TAB_PERMISSIONS,
  type UmTabId,
  usePermissions,
} from '../../../lib/permissions/index.js';
import { SegmentTabs } from '../../../components/segment-tabs.js';
import { EntitySearch } from '../components/shared/entity-search.js';
import { UsersTab } from '../components/tabs/users-tab.js';
import { DepartmentsTab } from '../components/tabs/departments-tab.js';
import { RolesTab } from '../components/tabs/roles-tab.js';
import { FeaturesTab } from '../components/tabs/features-tab.js';
import { ModulesTab } from '../components/tabs/modules-tab.js';
import { PermissionsTab } from '../components/tabs/permissions-tab.js';

const TAB_IDS = [
  'users',
  'departments',
  'roles',
  'features',
  'modules',
  'permissions',
] as const satisfies readonly UmTabId[];

type TabId = (typeof TAB_IDS)[number];

const TAB_ICONS: Record<TabId, typeof UsersIcon> = {
  users: UsersIcon,
  departments: BuildingOffice2Icon,
  roles: ShieldCheckIcon,
  features: PuzzlePieceIcon,
  modules: CubeIcon,
  permissions: KeyIcon,
};

function parseTab(tab: unknown): TabId {
  return TAB_IDS.includes(tab as TabId) ? (tab as TabId) : 'users';
}

export function UserManagementPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const search = useSearch({ strict: false });
  const activeTab = parseTab(search.tab);
  const { can } = usePermissions();
  const [listSearch, setListSearch] = useState('');

  const allowedTabs = useMemo(
    () => TAB_IDS.filter((id) => can(UM_TAB_PERMISSIONS[id])),
    [can],
  );

  useEffect(() => {
    if (allowedTabs.length === 0) return;
    if (!allowedTabs.includes(activeTab)) {
      void navigate({
        to: '/user-management',
        search: { tab: allowedTabs[0] },
        replace: true,
      });
    }
  }, [activeTab, allowedTabs, navigate]);

  const visibleTab = allowedTabs.includes(activeTab)
    ? activeTab
    : allowedTabs[0];

  const tabItems = useMemo(
    () =>
      allowedTabs.map((id) => {
        const Icon = TAB_ICONS[id];
        return {
          id,
          label: t(`userManagement:tabs.${id}`),
          icon: <Icon aria-hidden />,
        };
      }),
    [allowedTabs, t],
  );

  const onTabChange = (id: TabId) => {
    setListSearch('');
    void navigate({
      to: '/user-management',
      search: { tab: id },
    });
  };

  return (
    <FeatureScrollPage
      bodyClassName="flex min-h-0 flex-1 flex-col !overflow-hidden"
      header={
        <div className="space-y-4 mb-2.5">
          <PageHeader
            title={t('userManagement:title')}
            description={t('userManagement:description')}
            icon={UsersIcon}
          />
          {tabItems.length > 0 && visibleTab ? (
            <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between xl:gap-3">
              <div className="flex h-9 min-w-0 items-center xl:w-auto">
                <SegmentTabs
                  items={tabItems}
                  value={visibleTab}
                  onChange={onTabChange}
                  aria-label={t('userManagement:title')}
                  className="!mb-0 min-w-0"
                />
              </div>
              <div className="flex h-9 w-full min-w-0 items-center xl:w-64 xl:flex-none">
                <EntitySearch
                  value={listSearch}
                  onChange={setListSearch}
                  className="!h-9 !w-full"
                />
              </div>
            </div>
          ) : null}
        </div>
      }
    >
      {visibleTab === 'users' && <UsersTab search={listSearch} />}
      {visibleTab === 'departments' && (
        <DepartmentsTab search={listSearch} />
      )}
      {visibleTab === 'roles' && <RolesTab search={listSearch} />}
      {visibleTab === 'features' && <FeaturesTab search={listSearch} />}
      {visibleTab === 'modules' && <ModulesTab search={listSearch} />}
      {visibleTab === 'permissions' && (
        <PermissionsTab search={listSearch} />
      )}
    </FeatureScrollPage>
  );
}
