import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from '@tanstack/react-router';
import {
  ArrowRightOnRectangleIcon,
  CheckIcon,
  ChevronRightIcon,
  ChevronUpDownIcon,
  LanguageIcon,
  MoonIcon,
  SunIcon,
  UserCircleIcon,
  Cog6ToothIcon,
  KeyIcon,
} from '@heroicons/react/24/outline';
import {
  supportedLanguages,
  useLanguage,
  useTranslation,
} from '@clm/language';
import { cn } from '../features/form-builder/lib/utils.js';
import { useProfileStore } from '../lib/profile/store.js';
// ponytail: Recent activity menu entry hidden for now — re-import RecentActivityPopup + ClockIcon when restoring.

type ProfileMenuProps = {
  firstName: string;
  lastName: string;
  email: string;
  roleLabel?: string | null;
  onSignOut: () => void;
  showChangePassword?: boolean;
  onChangePassword?: () => void;
  /** Top-bar avatar menu (Jira-style). `sidebar` kept for compatibility. */
  variant?: 'header' | 'sidebar';
  compact?: boolean;
};

type MenuCoords = {
  top?: number;
  bottom?: number;
  left: number;
};

function isDarkTheme(theme: string): boolean {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  return (
    typeof document !== 'undefined' &&
    document.documentElement.dataset.theme === 'dark'
  );
}

/** First character uppercased; rest unchanged (handles lowercase stored names). */
function capitalizeFirst(value: string): string {
  const s = value.trim();
  if (!s) return s;
  return s.charAt(0).toLocaleUpperCase() + s.slice(1);
}

export function ProfileMenu({
  firstName,
  lastName,
  email,
  roleLabel,
  onSignOut,
  showChangePassword = false,
  onChangePassword,
  variant = 'header',
  compact = false,
}: ProfileMenuProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const avatarPreviewUrl = useProfileStore((s) => s.avatarPreviewUrl);
  const theme = useProfileStore((s) => s.theme);
  const setTheme = useProfileStore((s) => s.setTheme);
  const setLanguagePref = useProfileStore((s) => s.setLanguage);
  const { currentLanguage, changeLanguage, isRTL } = useLanguage();
  const displayName =
    `${capitalizeFirst(firstName)} ${capitalizeFirst(lastName)}`.trim() ||
    email;
  const initials =
    `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() ||
    email.charAt(0).toUpperCase();
  const isSidebar = variant === 'sidebar';
  const showDetails = isSidebar ? !compact : false;
  const dark = isDarkTheme(theme);
  const ThemeIcon = dark ? SunIcon : MoonIcon;
  const themeLabel = dark
    ? t('settings:themeLight')
    : t('settings:themeDark');
  const langBase = currentLanguage.split('-')[0] ?? 'en';
  const currentLangLabel =
    supportedLanguages.find((l) => l.code === langBase)?.nativeLabel ??
    langBase;

  useEffect(() => {
    if (!open) setLangOpen(false);
  }, [open]);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    function place() {
      const el = triggerRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const menuWidth = 256;
      const gap = 8;
      const left = Math.min(
        Math.max(8, r.left),
        window.innerWidth - menuWidth - 8,
      );
      if (isSidebar) {
        setCoords({
          bottom: window.innerHeight - r.top + gap,
          left,
        });
      } else {
        setCoords({
          top: r.bottom + gap,
          left: Math.min(
            Math.max(8, r.right - menuWidth),
            window.innerWidth - menuWidth - 8,
          ),
        });
      }
    }
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, isSidebar]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const menu =
    open && coords
      ? createPortal(
          <>
            <div
              className="fixed inset-0 z-[70] bg-black/20"
              aria-hidden
              onClick={() => setOpen(false)}
            />
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              className="clm-profile-menu fixed z-[80] w-64 overflow-hidden rounded-xl border border-brand-border bg-clm-surface shadow-[var(--clm-shadow-md)]"
              style={{
                top: coords.top,
                bottom: coords.bottom,
                left: coords.left,
              }}
            >
              <div className="border-b border-brand-border px-4 py-3">
                <p className="truncate text-sm font-semibold text-brand-ink">
                  {displayName}
                </p>
                <p className="truncate text-xs text-brand-ink/55">{email}</p>
              </div>
              <div className="py-1">
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-2.5 text-sm text-brand-ink transition-colors hover:bg-brand-hover hover:text-brand"
                  onClick={() => {
                    setOpen(false);
                    void navigate({ to: '/profile' });
                  }}
                >
                  <Cog6ToothIcon
                    className="h-4 w-4 shrink-0 text-brand"
                    aria-hidden
                  />
                  {t('settings:profileSettings')}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  aria-haspopup="menu"
                  aria-expanded={langOpen}
                  className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-2.5 text-sm text-brand-ink transition-colors hover:bg-brand-hover hover:text-brand"
                  onClick={() => setLangOpen((v) => !v)}
                >
                  <LanguageIcon
                    className="h-4 w-4 shrink-0 text-brand"
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1 truncate text-start">
                    {t('settings:language')}
                  </span>
                  <span className="truncate text-xs text-brand-ink/45">
                    {currentLangLabel}
                  </span>
                  <ChevronRightIcon
                    className={cn(
                      'h-3.5 w-3.5 shrink-0 text-brand-ink/40 transition-transform',
                      langOpen ? 'rotate-90' : isRTL && 'rotate-180',
                    )}
                    aria-hidden
                  />
                </button>
                {langOpen ? (
                  <div
                    role="menu"
                    aria-label={t('settings:language')}
                    className="border-y border-brand-border/70 bg-clm-canvas/60 py-1"
                  >
                    {supportedLanguages.map((lang) => {
                      const selected = lang.code === langBase;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          role="menuitemradio"
                          aria-checked={selected}
                          className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-2 ps-10 text-sm text-brand-ink transition-colors hover:bg-brand-hover hover:text-brand"
                          onClick={() => {
                            setLanguagePref(lang.code);
                            void changeLanguage(lang.code);
                            setLangOpen(false);
                            setOpen(false);
                          }}
                        >
                          <span className="min-w-0 flex-1 truncate text-start">
                            {lang.nativeLabel}
                          </span>
                          {selected ? (
                            <CheckIcon
                              className="h-4 w-4 shrink-0 text-brand"
                              aria-hidden
                            />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-2.5 text-sm text-brand-ink transition-colors hover:bg-brand-hover hover:text-brand"
                  onClick={() => {
                    setTheme(dark ? 'light' : 'dark');
                  }}
                >
                  <ThemeIcon
                    className="h-4 w-4 shrink-0 text-brand"
                    aria-hidden
                  />
                  {themeLabel}
                </button>
                {showChangePassword ? (
                  <button
                    type="button"
                    role="menuitem"
                    className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-2.5 text-sm text-brand-ink transition-colors hover:bg-brand-hover hover:text-brand"
                    onClick={() => {
                      setOpen(false);
                      onChangePassword?.();
                    }}
                  >
                    <KeyIcon
                      className="h-4 w-4 shrink-0 text-brand"
                      aria-hidden
                    />
                    {t('settings:changePassword')}
                  </button>
                ) : null}
              </div>
              <div className="border-t border-brand-border py-1">
                <button
                  type="button"
                  role="menuitem"
                  className={cn(
                    'flex w-full cursor-pointer items-center gap-2.5 px-4 py-2.5 text-sm font-medium',
                    'text-danger hover:bg-danger-50 dark:hover:bg-danger/15',
                  )}
                  onClick={() => {
                    setOpen(false);
                    onSignOut();
                  }}
                >
                  <ArrowRightOnRectangleIcon
                    className="h-4 w-4 shrink-0"
                    aria-hidden
                  />
                  {t('auth:signOut')}
                </button>
              </div>
            </div>
          </>,
          document.body,
        )
      : null;

  return (
    <div className={cn(isSidebar ? 'w-full' : 'w-auto')}>
      <button
        ref={triggerRef}
        type="button"
        className={cn(
          'clm-profile-trigger flex cursor-pointer items-center transition-colors duration-150',
          isSidebar
            ? cn(
                'w-full gap-2.5 rounded-lg p-2 hover:bg-brand-hover',
                compact && 'justify-center p-1.5',
              )
            : 'rounded-full p-1 hover:bg-brand-hover',
        )}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={menuId}
        aria-label={displayName}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="clm-profile-avatar flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg text-xs font-semibold">
          {avatarPreviewUrl ? (
            <img
              src={avatarPreviewUrl}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <span aria-hidden>
              {initials || <UserCircleIcon className="h-5 w-5" />}
            </span>
          )}
        </span>
        {showDetails ? (
          <span className="min-w-0 flex-1 text-start">
            <span className="block truncate text-sm font-semibold leading-tight text-brand-ink">
              {displayName}
            </span>
            <span className="block truncate text-xs leading-tight text-brand-ink/55">
              {roleLabel || email}
            </span>
          </span>
        ) : null}
        {isSidebar && !compact ? (
          <ChevronUpDownIcon
            className="h-4 w-4 shrink-0 text-brand-ink/45"
            aria-hidden
          />
        ) : null}
      </button>
      {menu}
    </div>
  );
}
