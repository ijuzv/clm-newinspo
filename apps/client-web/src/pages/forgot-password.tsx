import { useForm } from '@tanstack/react-form';
import { Link, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { Alert, Button, Input, Label } from '@heroui/react';
import { AuthFormPanel, AuthLayout } from '@clm/auth-ui';
import { useTranslation } from '@clm/language';
import { authClient } from '../lib/auth-client.js';

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const { redirect: redirectTo } = useSearch({ from: '/forgot-password' });
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const form = useForm({
    defaultValues: { email: '' },
    onSubmit: async ({ value }) => {
      setError('');
      setSent(false);
      await authClient.requestPasswordReset(
        {
          email: value.email,
          redirectTo: `${window.location.origin}/reset-password`,
        },
        {
          onSuccess: () => setSent(true),
          onError: (ctx) =>
            setError(ctx.error.message ?? t('auth:resetPasswordFailed')),
        },
      );
    },
  });

  return (
    <AuthLayout variant="client">
      <AuthFormPanel
        title={t('auth:forgotPasswordTitle')}
        description={t('auth:forgotPasswordDescription')}
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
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
          {sent && (
            <Alert status="success">
              <Alert.Description>{t('auth:resetLinkSent')}</Alert.Description>
            </Alert>
          )}
          {error && (
            <Alert status="danger">
              <Alert.Description>{error}</Alert.Description>
            </Alert>
          )}
          <Button type="submit" isPending={form.state.isSubmitting}>
            {t('auth:sendResetLink')}
          </Button>
          <p className="text-center text-sm text-brand-muted">
            <Link
              to="/sign-in"
              search={{ redirect: redirectTo }}
              className="text-primary hover:underline"
            >
              {t('auth:backToSignIn')}
            </Link>
          </p>
        </form>
      </AuthFormPanel>
    </AuthLayout>
  );
}
