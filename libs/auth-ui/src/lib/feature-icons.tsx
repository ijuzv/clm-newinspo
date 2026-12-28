import type { AuthFeatureSlide } from './auth-branding.js';

const iconClass = 'h-12 w-12 text-white/90';

export function FeatureIcon({ icon }: { icon: AuthFeatureSlide['icon'] }) {
  switch (icon) {
    case 'contracts':
      return (
        <svg className={iconClass} viewBox="0 0 48 48" fill="none" aria-hidden>
          <rect
            x="8"
            y="6"
            width="28"
            height="36"
            rx="3"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path
            d="M16 16h16M16 24h16M16 32h10"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'workflow':
      return (
        <svg className={iconClass} viewBox="0 0 48 48" fill="none" aria-hidden>
          <circle cx="12" cy="24" r="5" stroke="currentColor" strokeWidth="2" />
          <circle cx="36" cy="12" r="5" stroke="currentColor" strokeWidth="2" />
          <circle cx="36" cy="36" r="5" stroke="currentColor" strokeWidth="2" />
          <path
            d="M17 22l14-8M17 26l14 8"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'insights':
      return (
        <svg className={iconClass} viewBox="0 0 48 48" fill="none" aria-hidden>
          <path
            d="M8 36l10-12 8 8 14-18"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect
            x="6"
            y="6"
            width="36"
            height="36"
            rx="4"
            stroke="currentColor"
            strokeWidth="2"
          />
        </svg>
      );
  }
}
