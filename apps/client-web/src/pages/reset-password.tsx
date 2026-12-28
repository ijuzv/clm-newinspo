import { useForm } from '@tanstack/react-form';
import { Link, useRouter, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { Alert, Button, Input, Label } from '@heroui/react';
import { AuthFormPanel, AuthLayout } from '@clm/auth-ui';
import { useTranslation } from '@clm/language';
import { authClient } from '../lib/auth-client.js';

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { token, error: tokenError } = useSearch({ from: '/reset-password' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const invalidToken =
    tokenError === 'INVALID_TOKEN' || tokenError === 'invalid_token';

  const form = useForm({
    defaultValues: { password: '', confirmPassword: '' },
    onSubmit: async ({ value }) => {
      setError('');
      if (!token) {
        setError(t('auth:invalidResetToken'));
        return;
      }
      if (value.password !== value.confirmPassword) {
        setError(t('auth:passwordMismatch'));
        return;
      }
      await authClient.resetPassword(
        { newPassword: value.password, token },
        {
          onSuccess: () => {
            setSuccess(true);
            window.setTimeout(
              () =>
                void router.navigate({
                  to: '/sign-in',
                  search: {
                    redirect: undefined,
                    error: undefined,
                    error_description: undefined,
                  },
                }),
              2000,
            );
          },
          onError: (ctx) =>
            setError(ctx.error.message ?? t('auth:resetPasswordFailed')),
        },
      );
    },
  });

  return (
    <AuthLayout variant="client">
      <AuthFormPanel
        title={t('auth:resetPasswordTitle')}
        description={t('auth:resetPasswordDescription')}
      >
        {invalidToken || (!token && !success) ? (
          <div className="flex flex-col gap-4">
            <Alert status="danger">
              <Alert.Description>
                {t('auth:invalidResetToken')}
              </Alert.Description>
            </Alert>
            <Link
              to="/forgot-password"
              search={{ redirect: undefined }}
              className="text-center text-sm text-primary hover:underline"
            >
              {t('auth:forgotPassword')}
            </Link>
          </div>
        ) : success ? (
          <Alert status="success">
            <Alert.Description>
              {t('auth:resetPasswordSuccess')}
            </Alert.Description>
          </Alert>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void form.handleSubmit();
            }}
          >
            <form.Field name="password">
              {(field) => (
                <div className="flex flex-col gap-1">
                  <Label>{t('auth:newPassword')}</Label>
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={field.state.value}
                    onChange={(e) => field.handleChange(e.target.value)}
                    onBlur={field.handleBlur}
                    required
                  />
                </div>
              )}
            </form.Field>
            <form.Field name="confirmPassword">
              {(field) => (
                <div className="flex flex-col gap-1">
                  <Label>{t('auth:confirmPassword')}</Label>
                  <Input
                    type="password"
                    autoComplete="new-password"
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
              {t('auth:resetPassword')}
            </Button>
          </form>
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
