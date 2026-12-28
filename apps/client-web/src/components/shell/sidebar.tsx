import { Link, useRouterState } from '@tanstack/react-router';
import { Tooltip } from '@heroui/react';
import type { ComponentType, SVGProps } from 'react';
import { useLanguage, useTranslation } from '@clm/language';
import { cn } from '../../features/form-builder/lib/utils.js';
import { normalizeCode } from '../../lib/profile/paths.js';
import { moduleIcon } from '../../lib/shell/module-icons.js';
import { resolveModulePath } from '../../lib/shell/module-path.js';
import {
  navFeatureLabel,
  navModuleLabel,
} from '../../lib/shell/nav-labels.js';
import type { ProfileNavFeature } from '../../lib/profile/types.js';
import { ProfileMenu } from '../profile-menu.js';

type ShellSidebarProps = {
  navigation: ProfileNavFeature[];
  compact: boolean;
  collapsed: boolean;
  /** Desktop only — expand/collapse via the trailing border handle. */
  onToggleCollapse?: () => void;
  profile: {
    firstName: string;
    lastName: string;
    email: string;
    roleLabel?: string | null;
    showChangePassword?: boolean;
    onChangePassword?: () => void;
    onSignOut: () => void;
  };
};

function isOrphanFeature(feature: ProfileNavFeature): boolean {
  return feature.id === '_ungrouped' || feature.code === '_ungrouped';
}

function isActive(pathname: string, to: string): boolean {
  // Profile lives in the sidebar menu — never treat a sidebar item as current.
  if (pathname === '/profile' || pathname.startsWith('/profile/')) return false;
  if (to === '/') return pathname === '/';
  return pathname === to || pathname.startsWith(`${to}/`);
}

function NavItem({
  to,
  label,
  icon: Icon,
  compact,
}: {
  to: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  compact: boolean;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { isRTL } = useLanguage();
  const active = isActive(pathname, to);

  return (
    <Tooltip delay={0} closeDelay={0} isDisabled={!compact}>
      <Tooltip.Trigger className="clm-sidebar-tooltip-trigger">
        <Link
          to={to}
          aria-label={label}
          aria-current={active ? 'page' : undefined}
          className={cn(
            'clm-sidebar-link',
            active && 'clm-sidebar-link--active',
          )}
        >
          <Icon className="clm-sidebar-link-icon" aria-hidden />
          <span className="clm-sidebar-link-label truncate" aria-hidden>
            {label}
          </span>
        </Link>
      </Tooltip.Trigger>
      <Tooltip.Content placement={isRTL ? 'left' : 'right'} showArrow>
        <Tooltip.Arrow />
        <p>{label}</p>
      </Tooltip.Content>
    </Tooltip>
  );
}

export function ShellSidebar({
  navigation,
  compact,
  collapsed,
  onToggleCollapse,
  profile,
}: ShellSidebarProps) {
  const { t } = useTranslation();

  if (collapsed) return null;

  const sections = navigation.filter((feature) => feature.modules.length > 0);
  const toggleLabel = compact
    ? t('navigation:expandSidebar', { defaultValue: 'Expand sidebar' })
    : t('navigation:collapseSidebar', { defaultValue: 'Collapse sidebar' });

  return (
    <aside
      id="clm-shell-sidebar"
      className={cn(
        'clm-sidebar min-h-0 shrink-0',
        compact && 'clm-sidebar--compact',
      )}
    >
      <nav className="clm-sidebar-nav" aria-label={t('navigation:mainNav')}>
        {sections.length === 0 ? (
          <p className="clm-sidebar-empty">{t('navigation:navLoading')}</p>
        ) : (
          sections.map((feature) => (
            <section key={feature.id} className="clm-sidebar-section">
              {!isOrphanFeature(feature) ? (
                <h2
                  className="clm-sidebar-section-title"
                  aria-hidden={compact || undefined}
                >
                  {navFeatureLabel(t, feature.code, feature.name)}
                </h2>
              ) : null}
              <ul className="clm-sidebar-list">
                {feature.modules.map((mod) => {
                  const to = resolveModulePath(mod.pageUrl, mod.code);
                  const Icon = moduleIcon(mod.logoUrl);
                  const key = normalizeCode(mod.code);
                  return (
                    <li key={`${feature.id}-${mod.id}-${key}`}>
                      <NavItem
                        to={to}
                        label={navModuleLabel(t, mod.code, mod.name)}
                        icon={Icon}
                        compact={compact}
                      />
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </nav>

      <div
        className={cn(
          'clm-sidebar-footer',
          compact && 'clm-sidebar-footer--compact',
        )}
      >
        <ProfileMenu
          firstName={profile.firstName}
          lastName={profile.lastName}
          email={profile.email}
          roleLabel={profile.roleLabel}
          onSignOut={profile.onSignOut}
          showChangePassword={profile.showChangePassword}
          onChangePassword={profile.onChangePassword}
          variant="sidebar"
          compact={compact}
        />
      </div>

      {onToggleCollapse ? (
        <button
          type="button"
          className="clm-sidebar-edge-toggle"
          aria-label={toggleLabel}
          title={toggleLabel}
          onClick={onToggleCollapse}
        />
      ) : null}
    </aside>
  );
}
