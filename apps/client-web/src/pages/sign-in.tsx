import { useForm } from '@tanstack/react-form';
import { Link, useRouter, useSearch } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { EyeIcon, EyeSlashIcon, ExclamationCircleIcon } from '@heroicons/react/24/outline';
import { Button, Input, InputGroup, Label, Spinner } from '@heroui/react';
import { AuthFormPanel, AuthLayout } from '@clm/auth-ui';
import { useTranslation } from '@clm/language';
import { appUrl } from '../lib/app-url.js';
import { authClient } from '../lib/auth-client.js';
import { clearSessionCache } from '../lib/auth-session.js';
import { isAuth0Enabled } from '../lib/auth-providers.js';

export function SignInPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const {
    redirect: redirectTo,
    error: oauthError,
    error_description: oauthErrorDescription,
  } = useSearch({ from: '/sign-in' });
  const [error, setError] = useState('');
  const [auth0Pending, setAuth0Pending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const submitLock = useRef(false);

  useEffect(() => {
    if (oauthErrorDescription) {
      setError(oauthErrorDescription);
      return;
    }
    if (oauthError) {
      setError(oauthError.replace(/_/g, ' '));
    }
  }, [oauthError, oauthErrorDescription]);

  const handleAuth0SignIn = async () => {
    setError('');
    setAuth0Pending(true);
    try {
      const { error: signInError } = await authClient.signIn.oauth2({
        providerId: 'auth0',
        callbackURL: appUrl(redirectTo ?? '/'),
        errorCallbackURL: appUrl('/sign-in'),
      });
      if (signInError) {
        setError(signInError.message ?? t('auth:signInFailed'));
      }
    } finally {
      setAuth0Pending(false);
    }
  };

  const form = useForm({
    defaultValues: { email: '', password: '' },
    onSubmit: async ({ value }) => {
      if (submitLock.current) return;
      submitLock.current = true;
      setError('');
      setSubmitting(true);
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
        setSubmitting(false);
      }
    },
  });

  return (
    <AuthLayout variant="client">
      <AuthFormPanel title={t('auth:signIn')}>
        <div className="flex flex-col gap-6">
          {isAuth0Enabled && (
            <>
              <Button
                type="button"
                className="w-full"
                isPending={auth0Pending}
                onPress={() => void handleAuth0SignIn()}
              >
                {t('auth:signInWithAuth0')}
              </Button>

              <div className="relative my-1 flex items-center justify-center">
                <div className="w-full border-t border-brand-border" />
                <span className="absolute bg-white px-3 text-xs uppercase text-muted">
                  {t('auth:orContinueWithEmail')}
                </span>
              </div>
            </>
          )}

          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (submitLock.current || submitting) return;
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
                      search={redirectTo ? { redirect: redirectTo } : {}}
                      className="text-xs text-primary hover:underline"
                    >
                      {t('auth:forgotPassword')}
                    </Link>
                  </div>
                  <InputGroup fullWidth>
                    <InputGroup.Input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                      onBlur={field.handleBlur}
                      required
                    />
                    <InputGroup.Suffix>
                      <button
                        type="button"
                        className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-brand-ink/50 hover:text-brand-ink"
                        aria-label={
                          showPassword
                            ? t('auth:hidePassword')
                            : t('auth:showPassword')
                        }
                        aria-pressed={showPassword}
                        onClick={() => setShowPassword((open) => !open)}
                      >
                        {showPassword ? (
                          <EyeSlashIcon className="size-5" aria-hidden />
                        ) : (
                          <EyeIcon className="size-5" aria-hidden />
                        )}
                      </button>
                    </InputGroup.Suffix>
                  </InputGroup>
                </div>
              )}
            </form.Field>
            {error ? (
              <p className="flex items-start gap-1.5 text-sm text-danger">
                <ExclamationCircleIcon
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden
                />
                <span>{error}</span>
              </p>
            ) : null}
            <Button type="submit" className="w-full" isPending={submitting}>
              {({ isPending }) => (
                <>
                  {isPending ? <Spinner color="current" size="sm" /> : null}
                  {t('auth:signIn')}
                </>
              )}
            </Button>
          </form>
        </div>
      </AuthFormPanel>
    </AuthLayout>
  );
}
