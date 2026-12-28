import { useEffect, useState } from 'react';
import { Outlet, useRouteContext, useRouterState } from '@tanstack/react-router';
import {
  Bars3Icon,
  Bars3BottomLeftIcon,
} from '@heroicons/react/24/outline';
import { Toast } from '@heroui/react';
import { LanguageSwitcher, useTranslation } from '@clm/language';
import { authClient } from '../lib/auth-client.js';
import { clearSessionCache } from '../lib/auth-session.js';
import { queryClient } from '../lib/query.js';
import { clearProfile, usePermissions, useProfileStore } from '../lib/profile/store.js';
import { ProfileMenu } from './profile-menu.js';
import { ShellSidebar } from './shell/sidebar.js';

const MOBILE_NAV_MQ = '(max-width: 767px)';
const SIDEBAR_COLLAPSED_KEY = 'clm-sidebar-collapsed';

function useIsMobileNav() {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia(MOBILE_NAV_MQ).matches
      : false,
  );

  useEffect(() => {
    const mq = window.matchMedia(MOBILE_NAV_MQ);
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return isMobile;
}

export function AppShell() {
  const { t } = useTranslation();
  const { session } = useRouteContext({ from: '/protected' });
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { navigation, profile, assignments, status, error } = useProfileStore();
  const { isGuest, isAdmin } = usePermissions();
  const guestOnly = isGuest && !isAdmin;
  const sidebarNav = navigation;
  const isMobileNav = useIsMobileNav();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [userCollapsedPref, setUserCollapsedPref] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
  });

  const isSidebarCollapsed = isMobileNav ? false : userCollapsedPref;
  const sidebarCompact = isSidebarCollapsed;
  const sidebarToggleExpanded = isMobileNav
    ? mobileNavOpen
    : !isSidebarCollapsed;

  function handleToggleCollapse() {
    const nextVal = !userCollapsedPref;
    setUserCollapsedPref(nextVal);
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(nextVal));
  }

  function handleSidebarToggle() {
    if (isMobileNav) {
      setMobileNavOpen((open) => !open);
      return;
    }
    handleToggleCollapse();
  }

  useEffect(() => {
    setMobileNavOpen(false);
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
    if (!isMobileNav) setMobileNavOpen(false);
  }, [isMobileNav]);

  async function signOut() {
    clearSessionCache();
    clearProfile();
    queryClient.clear();
    await authClient.signOut();
    window.location.href = '/sign-in';
  }

  const roleLabel = assignments[0]?.roleName ?? null;

  return (
    <div
      className={`admin-shell${sidebarCompact ? ' is-sidebar-compact' : ''}`}
    >
      <Toast.Provider placement="top end" />
      {!isMobileNav ? (
        <ShellSidebar
          navigation={sidebarNav}
          compact={sidebarCompact}
          emptyOk={guestOnly}
        />
      ) : null}

      {isMobileNav ? (
        <>
          <div
            className={`admin-shell-backdrop${mobileNavOpen ? ' is-open' : ''}`}
            aria-hidden={!mobileNavOpen}
            onClick={() => setMobileNavOpen(false)}
          />
          <div
            className={`admin-shell-drawer${mobileNavOpen ? ' is-open' : ''}`}
          >
            <ShellSidebar
              navigation={sidebarNav}
              compact={false}
              emptyOk={guestOnly}
              onNavigate={() => setMobileNavOpen(false)}
            />
          </div>
        </>
      ) : null}

      <div className="admin-shell-main">
        <header className="admin-shell-topbar">
          <div className="admin-shell-topbar-start">
            <button
              type="button"
              className="admin-shell-topbar-toggle"
              onClick={handleSidebarToggle}
              aria-expanded={sidebarToggleExpanded}
              aria-controls="admin-shell-sidebar"
              title={
                isMobileNav
                  ? mobileNavOpen
                    ? 'Close menu'
                    : 'Open menu'
                  : isSidebarCollapsed
                    ? 'Expand sidebar'
                    : 'Collapse sidebar'
              }
            >
              {sidebarToggleExpanded ? (
                <Bars3BottomLeftIcon className="h-5 w-5" aria-hidden />
              ) : (
                <Bars3Icon className="h-5 w-5" aria-hidden />
              )}
            </button>
            <span className="admin-shell-topbar-brand md:hidden">
              {t('navigation:adminBrand')}
            </span>
          </div>
          <div className="admin-shell-topbar-end">
            <LanguageSwitcher />
            <ProfileMenu
              firstName={profile?.firstName ?? ''}
              lastName={profile?.lastName ?? ''}
              email={profile?.email ?? session.user.email}
              roleLabel={roleLabel}
              onSignOut={() => void signOut()}
            />
          </div>
        </header>
        <main className="admin-main">
          {status === 'error' ? (
            <p className="px-6 py-8 text-sm text-red-700">
              {error ?? 'Profile could not be loaded.'}
            </p>
          ) : (
            <Outlet />
          )}
        </main>
      </div>
    </div>
  );
}
