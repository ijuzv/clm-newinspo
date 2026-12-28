import { useMemo } from 'react';
import { useProfileStore } from '../../lib/profile/store.js';
import {
  canAccessConfigModule,
  canAccessTriggersTab,
  hasAnyModuleSettingsAccess,
} from './config-access.js';

export function useConfigModuleAccess() {
  const assignments = useProfileStore((s) => s.assignments);
  const permissions = useProfileStore((s) => s.permissions);

  return useMemo(
    () => ({
      canModule: (moduleId: string) =>
        canAccessConfigModule(assignments, permissions, moduleId),
      showPrefixTab: hasAnyModuleSettingsAccess(assignments, permissions),
      showTriggersTab: canAccessTriggersTab(assignments, permissions),
    }),
    [assignments, permissions],
  );
}
