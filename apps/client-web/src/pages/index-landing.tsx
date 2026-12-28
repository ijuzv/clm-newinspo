import { useEffect } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { getFirstAllowedNavPath } from '../lib/permissions/nav-redirect.js';
import { useProfileStore } from '../lib/profile/store.js';
import { NothingToShowPage } from './nothing-to-show.js';

/**
 * Protected `/` — redirect to first allowed nav, or show empty state.
 */
export function IndexLandingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const status = useProfileStore((s) => s.status);
  const navigation = useProfileStore((s) => s.navigation);

  useEffect(() => {
    if (status !== 'ready' && status !== 'error') return;
    const path = getFirstAllowedNavPath(navigation);
    if (path !== '/') {
      void navigate({ to: path, replace: true });
    }
  }, [status, navigation, navigate]);

  if (status === 'idle' || status === 'loading') {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-brand-muted">
        {t('common:loading')}
      </div>
    );
  }

  const path = getFirstAllowedNavPath(navigation);
  if (path !== '/') {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-brand-muted">
        {t('common:loading')}
      </div>
    );
  }

  return <NothingToShowPage />;
}
