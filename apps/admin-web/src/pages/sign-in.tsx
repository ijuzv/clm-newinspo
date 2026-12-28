import { useForm } from '@tanstack/react-form';
import { Link, useRouter, useSearch } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { Alert, Button, Input, Label } from '@heroui/react';
import { AuthFormPanel, AuthLayout } from '@clm/auth-ui';
import { useTranslation } from '@clm/language';
import { authClient } from '../lib/auth-client.js';
import { clearSessionCache } from '../lib/auth-session.js';

export function SignInPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { redirect: redirectTo } = useSearch({ from: '/sign-in' });
  const [error, setError] = useState('');
  const submitLock = useRef(false);

  const form = useForm({
    defaultValues: { email: '', password: '' },
    onSubmit: async ({ value }) => {
      if (submitLock.current) return;
      submitLock.current = true;
      setError('');
      try {
        await authClient.signIn.email(
          { email: value.email, password: value.password },
          {
            onSuccess: () => {
              clearSessionCache();
              void router.navigate({ to: redirectTo ?? '/' });
            },
            onError: (ctx) =>
              setError(ctx.error.message ?? t('auth:signInFailed')),
          },
        );
      } finally {
        submitLock.current = false;
      }
    },
  });

  return (
    <AuthLayout variant="admin">
      <AuthFormPanel
        title={t('auth:signIn')}
        description={t('auth:adminPortal')}
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (submitLock.current) return;
            void form.handleSubmit();
          }}
        >
          <form.Field name="email">
            {(field) => (
              <div className="flex flex-col gap-1">
                <Label>{t('auth:email')}</Label>
                <Input
                  type="email"
                  autoComplete="email"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                  required
                />
              </div>
            )}
          </form.Field>
          <form.Field name="password">
            {(field) => (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <Label>{t('auth:password')}</Label>
                  <Link
                    to="/forgot-password"
                    search={{ redirect: redirectTo }}
                    className="text-xs text-primary hover:underline"
                  >
                    {t('auth:forgotPassword')}
                  </Link>
                </div>
                <Input
                  type="password"
                  autoComplete="current-password"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                  required
                />
              </div>
            )}
          </form.Field>
          {error && (
            <Alert status="danger">
              <Alert.Description>{error}</Alert.Description>
            </Alert>
          )}
          <Button type="submit" isPending={form.state.isSubmitting}>
            {t('auth:signIn')}
          </Button>
        </form>
      </AuthFormPanel>
    </AuthLayout>
  );
}
