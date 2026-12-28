import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import {
  UM_TAB_PERMISSIONS,
  type UmTabId,
} from '../../../lib/permissions/constants.js';
import { usePermissions } from '../../../lib/profile/store.js';
import { PermissionGate } from '../../../lib/permissions/permission-gate.js';
import {
  Button,
  Tab,
} from '../../../components/ui/index.js';
import {
  EmptyPanel,
  Page,
  PageHeader,
} from '../../tenant-management/components/ui.js';
import { moduleIcon } from '../../../lib/shell/module-icons.js';
import {
  FeaturesPanel,
  ModulesPanel,
  PermissionsPanel,
  RolesPanel,
  UsersPanel,
} from '../components/um-lists.js';

const TAB_IDS = [
  'users',
  'roles',
  'features',
  'modules',
  'permissions',
] as const satisfies readonly UmTabId[];

function parseTab(tab: unknown): UmTabId {
  return TAB_IDS.includes(tab as UmTabId) ? (tab as UmTabId) : 'users';
}

export function UserManagementPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const search = useSearch({ strict: false });
  const activeTab = parseTab(search.tab);
  const { can } = usePermissions();
  const [listSearch, setListSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const UmIcon = moduleIcon('UsersIcon');

  const allowedTabs = useMemo(
    () => TAB_IDS.filter((id) => can(UM_TAB_PERMISSIONS[id])),
    [can],
  );

  useEffect(() => {
    if (allowedTabs.length === 0) return;
    if (!allowedTabs.includes(activeTab)) {
      void navigate({
        to: '/user-management',
        search: { tab: allowedTabs[0], status: undefined },
        replace: true,
      });
    }
  }, [activeTab, allowedTabs, navigate]);

  const visibleTab = allowedTabs.includes(activeTab)
    ? activeTab
    : allowedTabs[0];

  return (
    <Page>
      <PageHeader
        icon={UmIcon}
        title={t('userManagement:title')}
        description={t('userManagement:description')}
        actions={
          <PermissionGate code="add_user_page">
            <Button
              size="sm"
              onPress={() => void navigate({ to: '/users/new' })}
            >
              {t('userManagement:actions.addUser')}
            </Button>
          </PermissionGate>
        }
      />

      {allowedTabs.length === 0 ? (
        <EmptyPanel title={t('userManagement:noAccess')} />
      ) : (
        <>
          <Tab
            aria-label="User management tabs"
            items={allowedTabs.map((id) => ({
              id,
              label: t(`userManagement:tabs.${id}`),
            }))}
            value={visibleTab}
            onChange={(id) =>
              void navigate({
                to: '/user-management',
                search: { tab: id, status: undefined },
              })
            }
          />

          {visibleTab === 'users' ? (
            <UsersPanel
              search={listSearch}
              appliedSearch={appliedSearch}
              onSearchChange={setListSearch}
              onApplySearch={() => setAppliedSearch(listSearch)}
            />
          ) : null}
          {visibleTab === 'roles' ? <RolesPanel /> : null}
          {visibleTab === 'features' ? <FeaturesPanel /> : null}
          {visibleTab === 'modules' ? <ModulesPanel /> : null}
          {visibleTab === 'permissions' ? <PermissionsPanel /> : null}
        </>
      )}
    </Page>
  );
}
