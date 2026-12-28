import type { ProfileNavFeature } from '../profile/types.js';
import { resolveModulePath } from '../shell/module-path.js';

/**
 * First module path from profile navigation (fallback `/`).
 */
export function getFirstAllowedNavPath(
  navigation: readonly ProfileNavFeature[] | null | undefined,
): string {
  if (!navigation?.length) return '/';
  for (const feature of navigation) {
    for (const mod of feature.modules) {
      const path = resolveModulePath(mod.pageUrl, mod.code);
      if (path) return path;
    }
  }
  return '/';
}
