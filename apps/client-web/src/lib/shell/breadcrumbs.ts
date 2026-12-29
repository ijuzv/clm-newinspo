import type { TFunction } from 'i18next';
import { normalizeCode } from '../profile/paths.js';
import { resolveModulePath } from './module-path.js';
import { navFeatureLabel, navModuleLabel } from './nav-labels.js';
import type { ProfileNavFeature } from '../profile/types.js';

export type Breadcrumb = { label: string; to?: string };

/** Pages that use their own chrome (greeting / settings tabs) — no breadcrumb. */
const HIDE_BREADCRUMBS = new Set([
  '/dashboard',
  '/ai-insights',
  '/profile',
]);

/**
 * RFP list uses its own toolbar + view switcher; the shell trail would just
 * duplicate "RFP / RFP" above the page header.
 */
const HIDE_BREADCRUMBS_PREFIXES = ['/rfp-management', '/rfp-management/new'];

/**
 * Breadcrumbs are always Feature / Module from profile navigation.
 * e.g. General / Home, Settings / User Management.
 */
export function buildBreadcrumbs(
  pathname: string,
  navigation: ProfileNavFeature[],
  t: TFunction,
): Breadcrumb[] {
  if (HIDE_BREADCRUMBS.has(pathname)) return [];
  if (
    HIDE_BREADCRUMBS_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  ) {
    return [];
  }

  const match = findNavMatch(pathname, navigation);
  if (!match) return [];

  const crumbs: Breadcrumb[] = [];

  if (match.feature.name && !isOrphanFeature(match.feature)) {
    crumbs.push({
      label: navFeatureLabel(t, match.feature.code, match.feature.name),
    });
  }
  crumbs.push({
    label: navModuleLabel(t, match.module.code, match.module.name),
    to: match.module.to,
  });

  if (pathname.includes('/users/new')) {
    crumbs.push({ label: t('common:newUser') });
  } else if (/\/users\/[^/]+\/edit$/.test(pathname)) {
    crumbs.push({ label: t('common:editUser') });
  } else if (
    /\/users\/[^/]+$/.test(pathname) &&
    !pathname.endsWith('/users/new')
  ) {
    crumbs.push({ label: t('common:user') });
  } else if (pathname.endsWith('/new') && !pathname.includes('/users/')) {
    crumbs.push({ label: t('common:new') });
  } else if (pathname.includes('/edit') && !pathname.includes('/users/')) {
    crumbs.push({ label: t('common:edit') });
  } else if (pathname.includes('/view') && pathname.startsWith('/workflows/')) {
    crumbs.push({ label: t('common:view') });
  }

  return crumbs;
}

function isOrphanFeature(feature: ProfileNavFeature): boolean {
  return feature.id === '_ungrouped' || feature.code === '_ungrouped';
}

function findNavMatch(
  pathname: string,
  navigation: ProfileNavFeature[],
): {
  feature: ProfileNavFeature;
  module: { name: string; code: string; to: string };
} | null {
  let best: {
    feature: ProfileNavFeature;
    module: { name: string; code: string; to: string };
    score: number;
  } | null = null;

  for (const feature of navigation) {
    for (const mod of feature.modules) {
      const to = resolveModulePath(mod.pageUrl, mod.code);
      const key = normalizeCode(mod.code);
      const isHomeMod = key === 'home' || to === '/';

      if (pathname === '/' && isHomeMod) {
        return {
          feature,
          module: { name: mod.name, code: mod.code, to: '/' },
        };
      }

      if (to === '/') continue;

      if (pathname === to || pathname.startsWith(`${to}/`)) {
        const score = to.length;
        if (!best || score > best.score) {
          best = {
            feature,
            module: { name: mod.name, code: mod.code, to },
            score,
          };
        }
      }
    }
  }

  return best ? { feature: best.feature, module: best.module } : null;
}
