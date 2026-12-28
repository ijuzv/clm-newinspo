import { useEffect } from 'react';
import { useProfileStore } from '../lib/profile/store.js';
import {
  applyBrandTheme,
  applyCachedBrandTheme,
  resolveBrandColors,
} from '../lib/preferences/brand-theme.js';

const apiBase = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

type ConfigBranding = {
  websiteTitle?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
};

/** Applies tenant colors on public and signed-in routes. */
export function BrandApplier() {
  const theme = useProfileStore((s) => s.theme);
  const platformBrand = useProfileStore((s) => s.platformBrand);

  useEffect(() => {
    applyCachedBrandTheme();
    let cancelled = false;
    void fetch(`${apiBase}/config`, { credentials: 'include' })
      .then(async (res) => {
        if (!res.ok) return;
        const body = (await res.json()) as { branding?: ConfigBranding };
        if (cancelled || !body.branding) return;
        const colors = resolveBrandColors(
          body.branding.primaryColor,
          body.branding.secondaryColor,
        );
        applyBrandTheme(colors);
        const title = body.branding.websiteTitle?.trim();
        if (title) document.title = title;
      })
      .catch(() => {
        /* keep cache / defaults */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!platformBrand?.primaryColor || !platformBrand.secondaryColor) {
      applyCachedBrandTheme();
      return;
    }
    applyBrandTheme(
      resolveBrandColors(
        platformBrand.primaryColor,
        platformBrand.secondaryColor,
      ),
    );
  }, [platformBrand, theme]);

  return null;
}
