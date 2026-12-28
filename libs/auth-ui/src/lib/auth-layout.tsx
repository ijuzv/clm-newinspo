import type { ReactNode } from 'react';
import { LanguageSwitcher, useTranslation } from '@clm/language';
import { authBranding, type AuthVariant } from './auth-branding.js';
import { FeatureCarousel } from './feature-carousel.js';

interface AuthLayoutProps {
  variant: AuthVariant;
  children: ReactNode;
}

const GUIDE_URL = 'https://docs.trial.trufyre.app/';

const brandKey = {
  admin: 'navigation:adminBrand',
  client: 'navigation:clientBrand',
} as const;

const exploreGuideClass =
  'inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/30 bg-black/25 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md transition-colors hover:bg-black/40';

function ExploreGuideLink({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <a
      href={GUIDE_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={className ?? exploreGuideClass}
    >
      {t('auth:exploreGuide')}
      <span aria-hidden className="text-sm leading-none">
        →
      </span>
    </a>
  );
}

export function AuthLayout({ variant, children }: AuthLayoutProps) {
  const { t } = useTranslation();
  const branding = authBranding[variant];

  return (
    <div className="flex min-h-dvh bg-primary p-4">
      <div className="flex min-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-3xl bg-white shadow-[0_25px_80px_rgb(0_0_0/0.35)] lg:flex-row">
        {/* Photo panel */}
        <aside
          className="relative flex min-h-52 flex-col overflow-hidden bg-cover bg-center p-6 text-white sm:min-h-64 sm:p-8 lg:w-1/2 lg:min-h-0 lg:p-10"
          style={{ backgroundImage: "url('/auth-hero.jpg')" }}
        >
          <div className="absolute inset-0 bg-black/60" aria-hidden />
          <div className="relative z-10 flex h-full min-h-0 flex-1 flex-col">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <img
                  src="/trufyre-mark-on-dark.png"
                  alt=""
                  className="size-9 shrink-0 lg:size-10"
                />
                <span className="truncate text-lg font-semibold tracking-tight lg:text-xl">
                  {t(brandKey[variant])}
                </span>
              </div>
              <ExploreGuideLink />
            </div>
            <div className="mt-auto hidden lg:block">
              <FeatureCarousel
                slides={branding.slides}
                accentClass="text-white"
                minimal
              />
            </div>
          </div>
        </aside>

        {/* Form panel */}
        <main className="relative flex flex-1 flex-col justify-center bg-white px-6 py-8 sm:px-10 sm:py-10 lg:px-12">
          <div className="absolute end-5 top-5 sm:end-6 sm:top-6">
            <LanguageSwitcher />
          </div>
          <div className="mx-auto w-full max-w-md pt-8 lg:pt-4">{children}</div>
        </main>
      </div>
    </div>
  );
}
