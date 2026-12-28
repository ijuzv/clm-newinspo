import {
  ComputerDesktopIcon,
  MoonIcon,
  SunIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { cn } from '../features/form-builder/lib/utils.js';
import type { ThemePreference } from '../lib/preferences/theme.js';
import { useProfileStore } from '../lib/profile/store.js';

const OPTIONS: {
  value: ThemePreference;
  icon: typeof SunIcon;
  labelKey: 'themeLight' | 'themeDark' | 'themeSystem';
}[] = [
  { value: 'light', icon: SunIcon, labelKey: 'themeLight' },
  { value: 'dark', icon: MoonIcon, labelKey: 'themeDark' },
  { value: 'system', icon: ComputerDesktopIcon, labelKey: 'themeSystem' },
];

type ThemeModeSwitcherProps = {
  /** `full` = icons + labels (settings). `icons` = icon-only (sidebar). */
  variant?: 'full' | 'icons';
  className?: string;
  /** Fired after the profile store theme updates (e.g. sync platform draft). */
  onChange?: (theme: ThemePreference) => void;
  /** Override radiogroup aria-label (defaults to settings:appearance). */
  ariaLabel?: string;
};

/** Light / dark / system — session-stored via profile store. */
export function ThemeModeSwitcher({
  variant = 'full',
  className,
  onChange,
  ariaLabel,
}: ThemeModeSwitcherProps) {
  const { t } = useTranslation();
  const theme = useProfileStore((s) => s.theme);
  const setTheme = useProfileStore((s) => s.setTheme);
  const iconsOnly = variant === 'icons';

  return (
    <div
      className={cn(
        'clm-theme-control',
        iconsOnly && 'clm-theme-control--icons',
        className,
      )}
      role="radiogroup"
      aria-label={ariaLabel ?? t('settings:appearance')}
    >
      {OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const selected = theme === opt.value;
        const label = t(`settings:${opt.labelKey}`);
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={label}
            title={label}
            className={cn('clm-theme-control-option', selected && 'is-selected')}
            onClick={() => {
              setTheme(opt.value);
              onChange?.(opt.value);
            }}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {iconsOnly ? null : <span>{label}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** @deprecated Prefer ThemeModeSwitcher — kept for existing settings import. */
export { ThemeModeSwitcher as AppearanceThemeControl };
