import { useParams } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useTranslation } from '@clm/language';

const apiBase = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

/** Magic-link landing: bounce to vendor via API 302. */
export function EsignPage() {
  const { t } = useTranslation();
  const { token } = useParams({ from: '/esign/$token' });

  useEffect(() => {
    const url = `${apiBase.replace(/\/$/, '')}/esign/${encodeURIComponent(token)}/open`;
    window.location.replace(url);
  }, [token]);

  return (
    <div style={{ padding: 24, maxWidth: 960, margin: '0 auto' }}>
      <p>{t('common:openingSigningSession')}</p>
    </div>
  );
}
