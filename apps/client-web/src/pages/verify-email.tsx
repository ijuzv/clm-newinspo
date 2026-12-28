import { Link, useSearch } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Alert } from '@heroui/react';
import { AuthFormPanel, AuthLayout } from '@clm/auth-ui';
import { useTranslation } from '@clm/language';
import { authClient } from '../lib/auth-client.js';

export function VerifyEmailPage() {
  const { t } = useTranslation();
  const { token, error: verifyError } = useSearch({ from: '/verify-email' });
  const [status, setStatus] = useState<'pending' | 'success' | 'error'>(
    token ? 'pending' : 'error',
  );

  useEffect(() => {
    if (!token || verifyError) {
      setStatus('error');
      return;
    }
    void authClient.verifyEmail(
      { query: { token } },
      {
        onSuccess: () => setStatus('success'),
        onError: () => setStatus('error'),
      },
    );
  }, [token, verifyError]);

  return (
    <AuthLayout variant="client">
      <AuthFormPanel
        title={t('auth:verifyEmailTitle')}
        description={t('auth:verifyEmailDescription')}
      >
        {status === 'pending' && (
          <Alert status="accent">
            <Alert.Description>{t('common:loading')}</Alert.Description>
          </Alert>
        )}
        {status === 'success' && (
          <Alert status="success">
            <Alert.Description>
              {t('auth:verifyEmailSuccess')}
            </Alert.Description>
          </Alert>
        )}
        {status === 'error' && (
          <Alert status="danger">
            <Alert.Description>
              {verifyError
                ? t('auth:verifyEmailFailed')
                : t('auth:verifyEmailPending')}
            </Alert.Description>
          </Alert>
        )}
        <p className="mt-4 text-center text-sm text-brand-muted">
          <Link
            to="/sign-in"
            search={{ redirect: undefined }}
            className="text-primary hover:underline"
          >
            {t('auth:backToSignIn')}
          </Link>
        </p>
      </AuthFormPanel>
    </AuthLayout>
  );
}
