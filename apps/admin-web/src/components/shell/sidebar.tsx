import { Link, useRouterState } from '@tanstack/react-router';
import { Tooltip } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { moduleIcon } from '../../lib/shell/module-icons.js';
import type { ProfileNavFeature } from '../../lib/profile/types.js';

type ShellSidebarProps = {
  navigation: ProfileNavFeature[];
  compact: boolean;
  /** Empty nav is intentional while profile is loading, not an error. */
  emptyOk?: boolean;
  onNavigate?: () => void;
};

function isActive(pathname: string, to: string): boolean {
  if (pathname === '/profile' || pathname.startsWith('/profile/')) return false;
  if (to === '/') return pathname === '/';
  return pathname === to || pathname.startsWith(`${to}/`);
}

export function ShellSidebar({
  navigation,
  compact,
  emptyOk,
  onNavigate,
}: ShellSidebarProps) {
  const { t } = useTranslation();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const sections = navigation.filter((f) =>
    f.modules.some((m) => m.pageUrl),
  );

  return (
    <aside
      className={`admin-sidebar${compact ? ' is-compact' : ''}`}
      id="admin-shell-sidebar"
    >
      <div className="admin-sidebar-brand">
        <span className="admin-sidebar-brand-mark" aria-hidden>
          A
        </span>
        {!compact ? (
          <span className="admin-sidebar-brand-title">
            {t('navigation:adminBrand')}
          </span>
        ) : null}
      </div>
      <nav className="admin-sidebar-nav" aria-label={t('navigation:mainNav')}>
        {sections.length === 0 ? (
          emptyOk ? null : (
            <p className="admin-sidebar-section-title">
              {t('navigation:navLoading')}
            </p>
          )
        ) : (
          sections.map((feature) => (
            <div key={feature.id} className="admin-sidebar-section">
              {!compact ? (
                <p className="admin-sidebar-section-title">{feature.name}</p>
              ) : null}
              <ul className="admin-sidebar-list">
                {feature.modules
                  .filter((m) => m.pageUrl)
                  .map((mod) => {
                    const to = mod.pageUrl!;
                    const Icon = moduleIcon(mod.logoUrl);
                    const active = isActive(pathname, to);
                    const link = (
                      <Link
                        to={to}
                        aria-label={mod.name}
                        aria-current={active ? 'page' : undefined}
                        className={`admin-sidebar-link${active ? ' is-active' : ''}`}
                        onClick={onNavigate}
                      >
                        <Icon className="admin-sidebar-link-icon" aria-hidden />
                        <span className="admin-sidebar-link-label">
                          {mod.name}
                        </span>
                      </Link>
                    );
                    return (
                      <li key={mod.id}>
                        {compact ? (
                          <Tooltip delay={0} closeDelay={0}>
                            <Tooltip.Trigger className="admin-sidebar-tooltip-trigger">
                              {link}
                            </Tooltip.Trigger>
                            <Tooltip.Content placement="right" showArrow>
                              <Tooltip.Arrow />
                              <p>{mod.name}</p>
                            </Tooltip.Content>
                          </Tooltip>
                        ) : (
                          link
                        )}
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))
        )}
      </nav>
    </aside>
  );
}
