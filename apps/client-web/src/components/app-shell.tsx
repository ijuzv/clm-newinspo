import { useEffect, useRef, useState } from 'react';
import {
  Link,
  Outlet,
  useNavigate,
  useRouteContext,
  useRouterState,
} from '@tanstack/react-router';
import { Toast } from '@heroui/react';
import {
  BookOpenIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import {
  SidebarLeftCollapse,
  SidebarLeftExpand,
} from '../features/form-builder/components/icons.js';
import { useTranslation } from '@clm/language';
import { authClient } from '../lib/auth-client.js';
import { clearSessionCache } from '../lib/auth-session.js';
import { queryClient } from '../lib/query.js';
import { cn } from '../features/form-builder/lib/utils.js';
import { useProfileStore } from '../lib/profile/store.js';
import {
  resolveTheme,
  type ThemePreference,
} from '../lib/preferences/theme.js';
import { ChangePasswordModal } from './change-password-modal.js';
import { GlobalNavSearch } from './shell/global-nav-search.js';
import { ShellSidebar } from './shell/sidebar.js';
import { buildBreadcrumbs } from '../lib/shell/breadcrumbs.js';
import {
  AI_AGENTS_REOPEN_KEY,
  AI_AGENTS_RETURN_KEY,
} from '../features/ai-agents/suggestions.js';
import { AiAgentsPanel } from '../features/ai-agents/panel.js';
import { resetAskAiConversation } from '../features/ai-agents/chat/conversation.js';
import { AskAiFeedbackHost } from '../features/ai-agents/feedback/dialog.js';
import { AiAgentsTrigger } from '../features/ai-agents/trigger.js';
import { PERMISSIONS, usePermission } from '../lib/permissions/index.js';


const MOBILE_NAV_MQ = '(max-width: 767px)';
/** Phone + tablet: icon search / compact chrome (inline search from 1024px). */
const COMPACT_TOPBAR_MQ = '(max-width: 1023px)';

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false,
  );

  useEffect(() => {
    const mq = window.matchMedia(query);
    const sync = () => setMatches(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [query]);

  return matches;
}

/** Resolved light/dark including system preference changes. */
function useResolvedDark(themePref: ThemePreference) {
  const [isDark, setIsDark] = useState(
    () => resolveTheme(themePref) === 'dark',
  );

  useEffect(() => {
    const sync = () => setIsDark(resolveTheme(themePref) === 'dark');
    sync();
    if (themePref !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [themePref]);

  return isDark;
}

export function AppShell() {
  const { t } = useTranslation();
  const { session } = useRouteContext({ from: '/protected' });
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const canViewAskAi = usePermission(PERMISSIONS.VIEW_ASK_AI_PAGE);
  const profile = useProfileStore((s) => s.profile);
  const assignments = useProfileStore((s) => s.assignments);
  const navigation = useProfileStore((s) => s.navigation);
  const profileStatus = useProfileStore((s) => s.status);
  const themePref = useProfileStore((s) => s.theme);
  const platformBrand = useProfileStore((s) => s.platformBrand);
  const isDarkTheme = useResolvedDark(themePref);
  const brandTitle =
    platformBrand?.websiteTitle?.trim() || t('navigation:clientBrand');
  const brandLogoSrc =
    (isDarkTheme
      ? platformBrand?.darkLogoPreviewUrl
      : platformBrand?.logoPreviewUrl) ||
    (isDarkTheme ? '/trufyre-mark-on-dark.png' : '/trufyre-mark.png');

  useEffect(() => {
    if (brandTitle) document.title = brandTitle;
  }, [brandTitle]);

  useEffect(() => {
    const href = brandLogoSrc || '/trufyre-mark.png';
    const ensureLink = (rel: string, type?: string) => {
      let link = document.querySelector<HTMLLinkElement>(`link[rel='${rel}']`);
      if (!link) {
        link = document.createElement('link');
        link.rel = rel;
        document.head.appendChild(link);
      }
      if (type) link.type = type;
      link.href = href;
    };
    ensureLink('icon', 'image/png');
    ensureLink('apple-touch-icon');
  }, [brandLogoSrc]);

  const isVendor = useProfileStore(
    (s) =>
      s.profile?.userAccountType === 'external' || s.hasRoleCode('vendor'),
  );
  const isAdmin = useProfileStore((s) => s.hasRoleCode('admin'));
  const showGlobalSearch = profileStatus === 'ready' && isAdmin;
  // Ask AI is granted through its module permission but opens from the top bar,
  // so it must not become a duplicate primary-sidebar destination.
  const sidebarNavigation = navigation
    .map((feature) => ({
      ...feature,
      modules: feature.modules.filter((module) => module.code !== 'ask_ai'),
    }))
    .filter((feature) => feature.modules.length > 0);
  const loadProfile = useProfileStore((s) => s.load);
  const clearProfile = useProfileStore((s) => s.clear);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [aiAgentsOpen, setAiAgentsOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const passwordPrompted = useRef(false);
  const isMobileNav = useMediaQuery(MOBILE_NAV_MQ);
  const isCompactTopbar = useMediaQuery(COMPACT_TOPBAR_MQ);
  const navigate = useNavigate();

  // The Ask AI conversation outlives views; a different user must never see the previous user's chat.
  useEffect(
    () =>
      useProfileStore.subscribe((s, prev) => {
        if (s.status === 'idle' && prev.status !== 'idle') resetAskAiConversation();
      }),
    [],
  );

  // Admin module grants land in GET /profile. Reload that when the tab is shown again.
  useEffect(() => {
    function refreshProfile() {
      if (document.visibilityState !== 'visible') return;
      void loadProfile({ force: true });
    }
    document.addEventListener('visibilitychange', refreshProfile);
    return () => {
      document.removeEventListener('visibilitychange', refreshProfile);
    };
  }, [loadProfile]);

  useEffect(() => {
    if (!canViewAskAi) {
      setAiAgentsOpen(false);
      return;
    }
    if (pathname.startsWith('/ask-ai')) return;
    if (sessionStorage.getItem(AI_AGENTS_REOPEN_KEY) !== '1') return;
    sessionStorage.removeItem(AI_AGENTS_REOPEN_KEY);
    setAiAgentsOpen(true);
  }, [pathname, canViewAskAi]);

  const compactNav =
    pathname.startsWith('/form-builder') || pathname.startsWith('/workflows');
  const isBuilderEditor =
    /^\/form-builder(\/new|\/[^/]+\/(edit|preview))(\/|$)/.test(pathname) ||
    /^\/workflows(\/new|\/[^/]+\/(edit|view))(\/|$)/.test(pathname);
  const isBuilderList =
    pathname === '/form-builder' || pathname === '/workflows';
  const fullBleed =
    isBuilderEditor ||
    isBuilderList ||
    pathname.startsWith('/inbox') ||
    pathname.startsWith('/submissions') ||
    // RFP pages use FeatureScrollPage (inner body scroll).
    pathname.startsWith('/rfp-management') ||
    pathname.startsWith('/proposals') ||
    pathname.startsWith('/contract-finance') ||
    pathname.startsWith('/investments') ||
    pathname.startsWith('/investment') ||
    pathname.startsWith('/reimbursement') ||
    pathname.startsWith('/vendor-feedbacks') ||
    pathname === '/contracts' ||
    pathname.startsWith('/contracts/new') ||
    pathname.startsWith('/contracts/import') ||
    /\/contracts\/[^/]+\/edit(?:\/|$)/.test(pathname) ||
    pathname === '/dashboard' ||
    pathname.startsWith('/ask-ai') ||
    pathname.startsWith('/contract-repository') ||
    pathname.startsWith('/contracts-repository') ||
    pathname.startsWith('/vendor-management') ||
    pathname.startsWith('/user-management') ||
    pathname.startsWith('/notification-templates') ||
    pathname.startsWith('/connectors') ||
    pathname.startsWith('/configurations') ||
    /^\/guides(?:\/[^/]+)?\/?$/.test(pathname);

  const [userCollapsedPref, setUserCollapsedPref] = useState<boolean | null>(
    () => {
      if (typeof window !== 'undefined') {
        const stored = localStorage.getItem('clm-sidebar-collapsed');
        return stored !== null ? stored === 'true' : null;
      }
      return null;
    },
  );

  const isSidebarCollapsed =
    userCollapsedPref !== null ? userCollapsedPref : compactNav;

  const handleToggleCollapse = () => {
    const nextVal = !isSidebarCollapsed;
    setUserCollapsedPref(nextVal);
    if (typeof window !== 'undefined') {
      localStorage.setItem('clm-sidebar-collapsed', String(nextVal));
    }
  };

  const handleSidebarToggle = () => {
    if (isMobileNav) {
      setMobileNavOpen((open) => !open);
      return;
    }
    handleToggleCollapse();
  };

  const sidebarCompact = isMobileNav ? false : isSidebarCollapsed;
  const sidebarToggleExpanded = isMobileNav
    ? mobileNavOpen
    : !isSidebarCollapsed;

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (profileStatus !== 'ready' || !isVendor) return;
    if (!profile?.mustChangePassword || passwordPrompted.current) return;
    passwordPrompted.current = true;
    setChangePasswordOpen(true);
  }, [profileStatus, isVendor, profile?.mustChangePassword]);

  useEffect(() => {
    setMobileNavOpen(false);
    setMobileSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isMobileNav || !mobileNavOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isMobileNav, mobileNavOpen]);

  useEffect(() => {
    if (!isMobileNav) {
      setMobileNavOpen(false);
    }
  }, [isMobileNav]);

  useEffect(() => {
    if (!isCompactTopbar) {
      setMobileSearchOpen(false);
    }
  }, [isCompactTopbar]);

  useEffect(() => {
    if (!isCompactTopbar || !showGlobalSearch) return;
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setMobileSearchOpen(true);
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isCompactTopbar, showGlobalSearch]);

  const roleLabel = assignments[0]?.roleName ?? null;
  const breadcrumbs = buildBreadcrumbs(pathname, navigation, t);

  async function signOut() {
    clearSessionCache();
    clearProfile();
    queryClient.clear();
    await authClient.signOut();
    window.location.href = '/sign-in';
  }

  return (
    <div className="clm-shell">
      <Toast.Provider placement="top end" />

      <header className="clm-shell-topbar">
        <div className="clm-shell-topbar-start">
          <Link
            to="/"
            className="clm-shell-brand"
            aria-label={brandTitle}
          >
            <span className="clm-shell-brand-mark" aria-hidden>
              <img src={brandLogoSrc} alt="" />
            </span>
            <span className="clm-shell-brand-title">{brandTitle}</span>
          </Link>

          <button
            type="button"
            onClick={handleSidebarToggle}
            className="clm-shell-topbar-toggle"
            aria-expanded={sidebarToggleExpanded}
            aria-controls="clm-shell-sidebar"
            title={
              isMobileNav
                ? mobileNavOpen
                  ? t('navigation:closeMenu', { defaultValue: 'Close menu' })
                  : t('navigation:openMenu', { defaultValue: 'Open menu' })
                : isSidebarCollapsed
                  ? t('navigation:expandSidebar', {
                    defaultValue: 'Expand sidebar',
                  })
                  : t('navigation:collapseSidebar', {
                    defaultValue: 'Collapse sidebar',
                  })
            }
          >
            {sidebarToggleExpanded ? (
              <SidebarLeftCollapse className="h-5 w-6" strokeWidth={1.875} />
            ) : (
              <SidebarLeftExpand className="h-5 w-6" strokeWidth={1.875} />
            )}
          </button>
        </div>

        {!isCompactTopbar && showGlobalSearch ? (
          <div className="clm-shell-topbar-center">
            <GlobalNavSearch navigation={navigation} />
          </div>
        ) : null}

        <div className="clm-shell-topbar-end">
          <Link
            to="/guides"
            className="clm-shell-user-guide"
            aria-label={t('settings:guides', { defaultValue: 'User Guide' })}
            title={t('settings:guides', { defaultValue: 'User Guide' })}
          >
            <BookOpenIcon className="h-5 w-5 shrink-0" aria-hidden />
            <span className="clm-shell-user-guide-label">
              {t('settings:guides', { defaultValue: 'User Guide' })}
            </span>
          </Link>
          {isCompactTopbar && showGlobalSearch ? (
            <button
              type="button"
              className={cn(
                'clm-shell-search-trigger',
                mobileSearchOpen && 'clm-shell-search-trigger--active',
              )}
              aria-label={t('common:search', { defaultValue: 'Search' })}
              aria-expanded={mobileSearchOpen}
              onClick={() => setMobileSearchOpen(true)}
            >
              <MagnifyingGlassIcon className="h-5 w-5" aria-hidden />
            </button>
          ) : null}
        </div>

        {isCompactTopbar && showGlobalSearch && mobileSearchOpen ? (
          <div className="clm-shell-mobile-search" role="search">
            <button
              type="button"
              className="clm-shell-topbar-toggle"
              aria-label={t('common:close', { defaultValue: 'Close' })}
              onClick={() => setMobileSearchOpen(false)}
            >
              <XMarkIcon className="h-5 w-5" aria-hidden />
            </button>
            <GlobalNavSearch
              navigation={navigation}
              autoFocus
              onDismiss={() => setMobileSearchOpen(false)}
            />
          </div>
        ) : null}
      </header>

      <div className="clm-shell-body">
        <div
          className={cn(
            'fixed inset-0 z-40 bg-brand-ink/25 transition-opacity md:hidden',
            mobileNavOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
          )}
          aria-hidden={!mobileNavOpen}
          onClick={() => setMobileNavOpen(false)}
        />

        <div
          className={cn(
            'clm-shell-mobile-drawer',
            mobileNavOpen && 'clm-shell-mobile-drawer--open',
          )}
        >
          <ShellSidebar
            navigation={sidebarNavigation}
            compact={sidebarCompact}
            collapsed={false}
            onToggleCollapse={isMobileNav ? undefined : handleToggleCollapse}
            profile={{
              firstName: profile?.firstName ?? '',
              lastName: profile?.lastName ?? '',
              email: profile?.email ?? session.user.email,
              roleLabel,
              showChangePassword: isVendor,
              onChangePassword: () => setChangePasswordOpen(true),
              onSignOut: () => void signOut(),
            }}
          />
        </div>

        <div className="clm-shell-main">
          {breadcrumbs.length > 0 ? (
            <div className="clm-shell-breadcrumbs">
              {breadcrumbs.length > 0 ? (
                <nav
                  aria-label={t('common:breadcrumb')}
                  className="clm-shell-breadcrumbs-trail"
                >
                  {breadcrumbs.map((crumb, i) => (
                    <span
                      key={`${crumb.label}-${i}`}
                      className="flex items-center gap-1"
                    >
                      {i > 0 ? (
                        <span
                          aria-hidden
                          className="text-[color:color-mix(in_srgb,var(--clm-ink)_35%,transparent)]"
                        >
                          /
                        </span>
                      ) : null}
                      {crumb.to ? (
                        <Link
                          to={crumb.to}
                          className="transition-colors hover:text-[var(--clm-brand)]"
                        >
                          {crumb.label}
                        </Link>
                      ) : (
                        <span className="font-medium text-[var(--clm-ink)]">
                          {crumb.label}
                        </span>
                      )}
                    </span>
                  ))}
                </nav>
              ) : (
                <span />
              )}
            </div>
          ) : null}

          <main
            className={cn(
              'clm-shell-content min-h-0 flex-1',
              fullBleed
                ? 'flex flex-col overflow-hidden [&>*]:flex [&>*]:min-h-0 [&>*]:flex-1 [&>*]:flex-col'
                : 'overflow-auto scrollbar-none',
            )}
          >
            <Outlet />
          </main>
        </div>

        {canViewAskAi ? (
          <AiAgentsPanel
            open={aiAgentsOpen}
            onClose={() => setAiAgentsOpen(false)}
            onExpandFullPage={() => {
              sessionStorage.setItem(
                AI_AGENTS_RETURN_KEY,
                `${window.location.pathname}${window.location.search}`,
              );
              setAiAgentsOpen(false);
              void navigate({ to: '/ask-ai' });
            }}
          />
        ) : null}
        {canViewAskAi ? <AskAiFeedbackHost /> : null}
        <ChangePasswordModal
          open={changePasswordOpen}
          onClose={() => setChangePasswordOpen(false)}
        />
      </div>

      {canViewAskAi &&
        !pathname.startsWith('/ask-ai') &&
        !aiAgentsOpen ? (
        <div className="clm-ai-agents-fab">
          <AiAgentsTrigger onClick={() => setAiAgentsOpen(true)} />
        </div>
      ) : null}
    </div>
  );
}
